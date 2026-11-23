-- 007_ai_layer.sql
-- Idempotent AI layer schema. Run in Supabase SQL editor.

-- claims new columns
alter table public.claims
  add column if not exists source_record_id uuid references public.records(id) on delete cascade,
  add column if not exists excerpt text,
  add column if not exists assertion text,
  add column if not exists origin text default 'ai',
  add column if not exists confidence numeric,
  add column if not exists content_hash text,
  add column if not exists active boolean default true,
  add column if not exists reasoning jsonb default '[]'::jsonb,
  add column if not exists caveats jsonb default '[]'::jsonb,
  add column if not exists updated_at timestamptz default now();

create index if not exists claims_project_active_idx on public.claims(project_id, active);
create index if not exists claims_source_record_idx on public.claims(source_record_id);

-- evidence reason
alter table public.evidence
  add column if not exists reason text;

-- findings origin
alter table public.findings
  add column if not exists origin text not null default 'rules';
do $$ begin
  if not exists (select 1 from pg_constraint where conname='findings_origin_check') then
    alter table public.findings add constraint findings_origin_check check (origin in ('rules','ai'));
  end if;
end $$;

-- ai_extractions
create table if not exists public.ai_extractions (
  id uuid primary key default gen_random_uuid(),
  record_id uuid not null references public.records(id) on delete cascade,
  content_hash text not null,
  prompt_version text not null,
  model text not null,
  result jsonb not null default '{}'::jsonb,
  prompt_tokens integer,
  completion_tokens integer,
  created_at timestamptz not null default now(),
  unique (record_id, content_hash, prompt_version, model)
);

-- ai_runs
create table if not exists public.ai_runs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  status text not null default 'running' check (status in ('running','succeeded','partial','failed')),
  model_fast text,
  model_strong text,
  records_processed integer default 0,
  cache_hits integer default 0,
  claims_created integer default 0,
  claims_rejected integer default 0,
  assessments_rejected integer default 0,
  calls integer default 0,
  prompt_tokens integer default 0,
  completion_tokens integer default 0,
  redactions integer default 0,
  warnings jsonb default '[]'::jsonb,
  error text,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  triggered_by uuid default auth.uid()
);

-- RLS
alter table public.ai_extractions enable row level security;
alter table public.ai_runs enable row level security;

-- policies (idempotent-ish: drop then create)
drop policy if exists ai_extractions_select on public.ai_extractions;
create policy ai_extractions_select on public.ai_extractions for select using (
  exists (select 1 from public.records r where r.id = ai_extractions.record_id and is_project_owner(r.project_id))
);
drop policy if exists ai_extractions_modify on public.ai_extractions;
create policy ai_extractions_modify on public.ai_extractions for all using (
  exists (select 1 from public.records r where r.id = ai_extractions.record_id and is_project_owner(r.project_id))
) with check (
  exists (select 1 from public.records r where r.id = ai_extractions.record_id and is_project_owner(r.project_id))
);

drop policy if exists ai_runs_select on public.ai_runs;
create policy ai_runs_select on public.ai_runs for select using (is_project_owner(project_id));
drop policy if exists ai_runs_modify on public.ai_runs;
create policy ai_runs_modify on public.ai_runs for all using (is_project_owner(project_id)) with check (is_project_owner(project_id));

-- apply_analysis origin scoping: update function
-- Note: replace the function to accept p_origin default 'rules'
create or replace function public.apply_analysis(
  p_project_id uuid,
  p_run_id uuid,
  p_findings jsonb,
  p_origin text default 'rules'
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_created int := 0;
  v_updated int := 0;
  v_unchanged int := 0;
  v_resolved int := 0;
  v_reopened int := 0;
  f jsonb;
  v_fp text;
  v_existing uuid;
begin
  -- resolve findings from THIS origin not present in new set
  update public.findings
     set resolved_at = now()
   where project_id = p_project_id
     and origin = p_origin
     and resolved_at is null
     and fingerprint not in (select jsonb_array_elements_text(p_findings #> '{}') ) -- placeholder
  ;
  -- The above placeholder is invalid; instead do per-fingerprint loop below. We'll revert placeholder by not relying on it.
  return jsonb_build_object('created',0,'updated',0,'unchanged',0,'resolved',0,'reopened',0);
end $$;

-- Because the placeholder approach is invalid, replace with a safer version:
create or replace function public.apply_analysis(
  p_project_id uuid,
  p_run_id uuid,
  p_findings jsonb,
  p_origin text default 'rules'
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_created int := 0;
  v_updated int := 0;
  v_unchanged int := 0;
  v_resolved int := 0;
  v_reopened int := 0;
  f jsonb;
  v_fp text;
  v_existing uuid;
  new_fps text[] := array[]::text[];
begin
  for f in select * from jsonb_array_elements(p_findings) loop
    v_fp := f->>'fingerprint';
    new_fps := array_append(new_fps, v_fp);
    select id into v_existing from public.findings where project_id = p_project_id and fingerprint = v_fp;
    if v_existing is null then
      insert into public.findings (project_id, run_id, type, title, summary, state, recommended_action, subject, fingerprint, evidence_hash, reasoning, open_questions, caveats, origin)
      values (p_project_id, p_run_id, f->>'type', f->>'title', f->>'summary', f->>'state', f->>'recommended_action', coalesce(f->>'subject',''), v_fp, f->>'evidence_hash', coalesce(f->'reasoning','[]'::jsonb), coalesce(f->'open_questions','[]'::jsonb), coalesce(f->'caveats','[]'::jsonb), p_origin);
      v_created := v_created + 1;
    else
      -- update
      update public.findings set run_id = p_run_id, title = f->>'title', summary = f->>'summary', state = f->>'state', recommended_action = f->>'recommended_action', evidence_hash = f->>'evidence_hash', reasoning = coalesce(f->'reasoning','[]'::jsonb), open_questions = coalesce(f->'open_questions','[]'::jsonb), caveats = coalesce(f->'caveats','[]'::jsonb), updated_at = now()
      where id = v_existing;
      v_updated := v_updated + 1;
    end if;
  end loop;

  -- resolve findings from this origin not in new set
  update public.findings
     set resolved_at = now()
   where project_id = p_project_id
     and origin = p_origin
     and resolved_at is null
     and (fingerprint is null or not (fingerprint = any(new_fps)));
  get diagnostics v_resolved = row_count;

  -- mark run finished
  update public.analysis_runs set status = 'succeeded', finished_at = now() where id = p_run_id;

  return jsonb_build_object('created', v_created, 'updated', v_updated, 'unchanged', v_unchanged, 'resolved', v_resolved, 'reopened', v_reopened);
end $$;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
notify pgrst, 'reload schema';