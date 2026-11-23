-- NEXUM — Phase 4 analysis schema
-- Idempotent. Run in Supabase SQL editor.

-- 1. Add verified_resolution to finding_type (first statement, not used elsewhere here).
alter type public.finding_type add value if not exists 'verified_resolution';

-- 2. analysis_runs table
create table if not exists public.analysis_runs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  status text not null default 'running',
  rules_version text,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  record_count int,
  findings_created int default 0,
  findings_updated int default 0,
  findings_unchanged int default 0,
  findings_resolved int default 0,
  findings_reopened int default 0,
  warnings jsonb not null default '[]'::jsonb,
  error text,
  triggered_by uuid default auth.uid()
);

alter table public.analysis_runs enable row level security;

drop policy if exists "analysis_runs_project_owner" on public.analysis_runs;
create policy "analysis_runs_project_owner" on public.analysis_runs
  for all to authenticated
  using (public.is_project_owner(project_id))
  with check (public.is_project_owner(project_id));

create index if not exists analysis_runs_project_id_idx on public.analysis_runs (project_id);

-- 3. findings columns
alter table public.findings add column if not exists rule_id text;
alter table public.findings add column if not exists subject text default '';
alter table public.findings add column if not exists fingerprint text;
alter table public.findings add column if not exists evidence_hash text;
alter table public.findings add column if not exists reasoning jsonb not null default '[]'::jsonb;
alter table public.findings add column if not exists open_questions jsonb not null default '[]'::jsonb;
alter table public.findings add column if not exists caveats jsonb not null default '[]'::jsonb;
alter table public.findings add column if not exists needs_rereview boolean not null default false;
alter table public.findings add column if not exists resolved_at timestamptz;
alter table public.findings add column if not exists run_id uuid references public.analysis_runs (id) on delete set null;
alter table public.findings add column if not exists updated_at timestamptz not null default now();

create unique index if not exists findings_project_id_fingerprint_key
  on public.findings (project_id, fingerprint)
  where fingerprint is not null;

-- 4. finding_records columns
alter table public.finding_records add column if not exists stance public.evidence_stance not null default 'mentions';
alter table public.finding_records add column if not exists label text;
alter table public.finding_records add column if not exists position int not null default 0;
alter table public.finding_records add column if not exists excerpt text;

-- 5. records updated_at + trigger
alter table public.records add column if not exists updated_at timestamptz not null default now();

create or replace function public.records_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists records_updated_at on public.records;
create trigger records_updated_at
  before update on public.records
  for each row
  execute function public.records_set_updated_at();

-- 6. apply_analysis function
create or replace function public.apply_analysis(p_project_id uuid, p_run_id uuid, p_findings jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_finding jsonb;
  v_existing public.findings%rowtype;
  v_finding_id uuid;
  v_created int := 0;
  v_updated int := 0;
  v_unchanged int := 0;
  v_resolved int := 0;
  v_reopened int := 0;
  v_payload_fps text[] := array[]::text[];
  v_fp text;
begin
  if not public.is_project_owner(p_project_id) then
    raise exception 'not owner';
  end if;

  for v_finding in select * from jsonb_array_elements(p_findings) loop
    v_fp := v_finding->>'fingerprint';
    v_payload_fps := array_append(v_payload_fps, v_fp);

    select * into v_existing
    from public.findings
    where project_id = p_project_id and fingerprint = v_fp
    limit 1;

    if not found then
      insert into public.findings (
        project_id, type, title, summary, state, recommended_action,
        rule_id, subject, fingerprint, evidence_hash, reasoning, open_questions, caveats,
        review_status, run_id, needs_rereview, resolved_at, updated_at
      ) values (
        p_project_id,
        (v_finding->>'type')::public.finding_type,
        v_finding->>'title',
        v_finding->>'summary',
        (v_finding->>'state')::public.evidence_state,
        v_finding->>'recommended_action',
        v_finding->>'rule_id',
        coalesce(v_finding->>'subject', ''),
        v_fp,
        v_finding->>'evidence_hash',
        coalesce(v_finding->'reasoning', '[]'::jsonb),
        coalesce(v_finding->'open_questions', '[]'::jsonb),
        coalesce(v_finding->'caveats', '[]'::jsonb),
        'pending',
        p_run_id,
        false,
        null,
        now()
      )
      returning id into v_finding_id;
      v_created := v_created + 1;
    else
      v_finding_id := v_existing.id;
      if v_existing.evidence_hash = v_finding->>'evidence_hash' then
        if v_existing.resolved_at is null then
          update public.findings set run_id = p_run_id, updated_at = now() where id = v_finding_id;
          v_unchanged := v_unchanged + 1;
        else
          update public.findings set resolved_at = null, review_status = 'pending', needs_rereview = true, run_id = p_run_id, updated_at = now() where id = v_finding_id;
          v_reopened := v_reopened + 1;
        end if;
      else
        update public.findings set
          type = (v_finding->>'type')::public.finding_type,
          title = v_finding->>'title',
          summary = v_finding->>'summary',
          state = (v_finding->>'state')::public.evidence_state,
          recommended_action = v_finding->>'recommended_action',
          rule_id = v_finding->>'rule_id',
          subject = coalesce(v_finding->>'subject', ''),
          evidence_hash = v_finding->>'evidence_hash',
          reasoning = coalesce(v_finding->'reasoning', '[]'::jsonb),
          open_questions = coalesce(v_finding->'open_questions', '[]'::jsonb),
          caveats = coalesce(v_finding->'caveats', '[]'::jsonb),
          run_id = p_run_id,
          updated_at = now(),
          needs_rereview = case when review_status <> 'pending' then true else needs_rereview end,
          review_status = case when review_status <> 'pending' then 'pending'::public.review_status else review_status end
        where id = v_finding_id;
        delete from public.finding_records where finding_id = v_finding_id;
        v_updated := v_updated + 1;
      end if;
    end if;

    -- Insert finding_records if none exist (new or updated cleared)
    if not exists (select 1 from public.finding_records where finding_id = v_finding_id) then
      insert into public.finding_records (finding_id, record_id, stance, label, position, excerpt)
      select v_finding_id,
             r.id,
             coalesce((e.value->>'stance')::public.evidence_stance, 'mentions'),
             e.value->>'label',
             coalesce((e.value->>'position')::int, 0),
             e.value->>'excerpt'
      from jsonb_array_elements(coalesce(v_finding->'evidence', '[]'::jsonb)) as e(value)
      join public.records r on r.project_id = p_project_id and r.ref_id = e.value->>'ref_id';
    end if;
  end loop;

  -- Mark resolved findings
  update public.findings
  set resolved_at = now(), updated_at = now()
  where project_id = p_project_id
    and resolved_at is null
    and not (fingerprint = any(v_payload_fps));
  get diagnostics v_resolved = row_count;

  -- Update run row
  update public.analysis_runs
  set status = 'succeeded',
      finished_at = now(),
      record_count = (select count(*) from public.records where project_id = p_project_id),
      findings_created = v_created,
      findings_updated = v_updated,
      findings_unchanged = v_unchanged,
      findings_resolved = v_resolved,
      findings_reopened = v_reopened,
      warnings = '[]'::jsonb
  where id = p_run_id;

  return jsonb_build_object(
    'created', v_created,
    'updated', v_updated,
    'unchanged', v_unchanged,
    'resolved', v_resolved,
    'reopened', v_reopened
  );
end;
$$;

grant execute on function public.apply_analysis(uuid, uuid, jsonb) to authenticated;