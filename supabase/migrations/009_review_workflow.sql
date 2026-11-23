-- 009_review_workflow.sql
-- Human review workflow: accept, correct, reject, reopen.
-- Idempotent. Run in the Supabase SQL editor after 007_ai_layer.sql.
-- Does not touch apply_analysis or the rules engine.

-- ---------------------------------------------------------------------------
-- 1. reviews: what the reviewer decided, saw and corrected
-- ---------------------------------------------------------------------------

alter table public.reviews
  add column if not exists corrected_state public.evidence_state,
  add column if not exists corrected_summary text,
  add column if not exists reason text,
  add column if not exists evidence_hash text,
  add column if not exists created_at timestamptz not null default now();

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'reviews_reason_check') then
    alter table public.reviews
      add constraint reviews_reason_check
      check (
        reason is null
        or reason in ('false_positive', 'not_relevant', 'already_fixed', 'other')
      );
  end if;
end $$;

create index if not exists reviews_finding_created_idx
  on public.reviews (finding_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 2. findings: the human decision alongside the engine's state
-- ---------------------------------------------------------------------------

alter table public.findings
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid,
  add column if not exists human_state public.evidence_state,
  add column if not exists human_summary text;

-- A changed evidence hash returns the finding to pending and clears the stale
-- human correction. The review history in `reviews` is never deleted.
create or replace function public.findings_clear_human_on_evidence_change()
returns trigger
language plpgsql
as $$
begin
  if old.evidence_hash is distinct from new.evidence_hash
     and new.review_status = 'pending' then
    new.human_state := null;
    new.human_summary := null;
    new.reviewed_at := null;
    new.reviewed_by := null;
  end if;

  return new;
end;
$$;

drop trigger if exists findings_clear_human_on_evidence_change on public.findings;
create trigger findings_clear_human_on_evidence_change
  before update on public.findings
  for each row
  execute function public.findings_clear_human_on_evidence_change();

-- ---------------------------------------------------------------------------
-- 3. review_finding: the single way a review is recorded
-- ---------------------------------------------------------------------------

drop function if exists public.review_finding(
  uuid, public.review_status, text, text, public.evidence_state, text, text
);

create or replace function public.review_finding(
  p_finding_id uuid,
  p_decision public.review_status,
  p_note text default null,
  p_reason text default null,
  p_corrected_state public.evidence_state default null,
  p_corrected_summary text default null,
  p_expected_hash text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_finding public.findings%rowtype;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_summary text := nullif(btrim(coalesce(p_corrected_summary, '')), '');
  v_review_id uuid;
begin
  select * into v_finding
  from public.findings
  where id = p_finding_id
  for update;

  if not found then
    raise exception 'invalid_review: This finding no longer exists.'
      using errcode = 'P0001';
  end if;

  if not public.is_project_owner(v_finding.project_id) then
    raise exception 'invalid_review: You are not allowed to review this finding.'
      using errcode = 'P0001';
  end if;

  if p_expected_hash is not null
     and p_expected_hash is distinct from v_finding.evidence_hash then
    raise exception 'stale_finding'
      using errcode = 'P0001';
  end if;

  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'invalid_review: The note must be 500 characters or fewer.'
      using errcode = 'P0001';
  end if;

  if p_decision = 'rejected' then
    if v_reason is null then
      raise exception 'invalid_review: Choose a reason for rejecting this finding.'
        using errcode = 'P0001';
    end if;

    if v_reason not in ('false_positive', 'not_relevant', 'already_fixed', 'other') then
      raise exception 'invalid_review: Choose a valid rejection reason.'
        using errcode = 'P0001';
    end if;
  elsif p_decision = 'corrected' then
    if p_corrected_state is null and v_summary is null then
      raise exception 'invalid_review: Provide a corrected state or a corrected summary.'
        using errcode = 'P0001';
    end if;

    if v_summary is not null and char_length(v_summary) > 600 then
      raise exception 'invalid_review: The corrected summary must be 600 characters or fewer.'
        using errcode = 'P0001';
    end if;

    if p_corrected_state = v_finding.state
       and (v_summary is null or v_summary = btrim(coalesce(v_finding.summary, ''))) then
      raise exception 'invalid_review: Choose a different state or edit the summary so the correction is meaningful.'
        using errcode = 'P0001';
    end if;
  end if;

  insert into public.reviews (
    finding_id, reviewer_id, decision, note, reason,
    corrected_state, corrected_summary, evidence_hash
  ) values (
    p_finding_id, auth.uid(), p_decision, v_note, v_reason,
    case when p_decision = 'corrected' then p_corrected_state else null end,
    case when p_decision = 'corrected' then v_summary else null end,
    v_finding.evidence_hash
  )
  returning id into v_review_id;

  update public.findings
  set review_status = p_decision,
      needs_rereview = false,
      reviewed_at = case when p_decision = 'pending' then null else now() end,
      reviewed_by = case when p_decision = 'pending' then null else auth.uid() end,
      human_state = case when p_decision = 'corrected' then p_corrected_state else null end,
      human_summary = case when p_decision = 'corrected' then v_summary else null end,
      updated_at = now()
  where id = p_finding_id;

  return jsonb_build_object(
    'finding_id', p_finding_id,
    'review_status', p_decision,
    'review_id', v_review_id,
    'needs_rereview', false
  );
end;
$$;

revoke all on function public.review_finding(
  uuid, public.review_status, text, text, public.evidence_state, text, text
) from public;
grant execute on function public.review_finding(
  uuid, public.review_status, text, text, public.evidence_state, text, text
) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. v_reviewed_findings: the single source for outputs
-- ---------------------------------------------------------------------------

drop view if exists public.v_reviewed_findings;

create view public.v_reviewed_findings
with (security_invoker = true)
as
select
  f.id,
  f.project_id,
  f.type,
  f.title,
  f.state,
  f.human_state,
  coalesce(f.human_state, f.state) as effective_state,
  f.summary,
  f.human_summary,
  coalesce(f.human_summary, f.summary) as effective_summary,
  f.recommended_action,
  f.evidence_hash,
  f.review_status,
  f.reviewed_at,
  f.reviewed_by,
  f.needs_rereview,
  f.created_at,
  f.updated_at,
  coalesce(
    (
      select jsonb_agg(
        jsonb_build_object(
          'ref_id', r.ref_id,
          'stance', fr.stance,
          'label', fr.label,
          'excerpt', fr.excerpt,
          'position', fr.position
        )
        order by fr.position
      )
      from public.finding_records fr
      join public.records r on r.id = fr.record_id
      where fr.finding_id = f.id
    ),
    '[]'::jsonb
  ) as evidence
from public.findings f
where f.resolved_at is null
  and f.review_status in ('accepted', 'corrected');

-- ---------------------------------------------------------------------------
-- 5. review_counts: counts for the review progress UI
-- ---------------------------------------------------------------------------

create or replace function public.review_counts(p_project_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'pending', count(*) filter (where review_status = 'pending'),
    'accepted', count(*) filter (where review_status = 'accepted'),
    'corrected', count(*) filter (where review_status = 'corrected'),
    'rejected', count(*) filter (where review_status = 'rejected'),
    'needs_rereview', count(*) filter (where needs_rereview),
    'total', count(*)
  )
  from public.findings
  where project_id = p_project_id
    and resolved_at is null
    and public.is_project_owner(p_project_id);
$$;

grant execute on function public.review_counts(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Grants and schema reload
-- ---------------------------------------------------------------------------

grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------------
-- SQL to run: just this file (supabase/migrations/009_review_workflow.sql).
-- ---------------------------------------------------------------------------
