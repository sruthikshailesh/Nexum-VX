-- supabase/tests/review_check.sql
-- Database checks for the human review workflow (009_review_workflow.sql).
--
-- Run with:  supabase test db  (needs the pgTAP extension)
-- The script creates its own workspace, project, records and findings, runs as
-- the authenticated role, and rolls everything back at the end.
--
-- It covers: accept, correct (state only, summary only, both), reject with and
-- without a reason, reopen, a direct change between decisions, stale hash
-- refusal, another user being refused, apply_analysis keeping reviews, an
-- evidence change resetting to pending and clearing human fields while keeping
-- history, and v_reviewed_findings.

begin;

create extension if not exists pgtap;

select plan(28);

-- ---------------------------------------------------------------------------
-- Fixtures. Two auth users so ownership can be checked.
-- ---------------------------------------------------------------------------

insert into auth.users (id, email)
values
  ('00000000-0000-4000-8000-0000000000a1', 'reviewer-a@example.test'),
  ('00000000-0000-4000-8000-0000000000b2', 'reviewer-b@example.test')
on conflict (id) do nothing;

insert into public.workspaces (id, owner_id, name, kind)
values (
  '00000000-0000-4000-8000-0000000000c1',
  '00000000-0000-4000-8000-0000000000a1',
  'Review checks',
  'personal'
)
on conflict (id) do nothing;

insert into public.projects (id, workspace_id, name)
values (
  '00000000-0000-4000-8000-0000000000d1',
  '00000000-0000-4000-8000-0000000000c1',
  'Review checks project'
)
on conflict (id) do nothing;

insert into public.records (id, project_id, ref_id, type, title, body)
values
  (
    '00000000-0000-4000-8000-0000000000e1',
    '00000000-0000-4000-8000-0000000000d1',
    'DOC-001',
    'document',
    'Architecture',
    'Elasticsearch is part of the architecture.'
  ),
  (
    '00000000-0000-4000-8000-0000000000e2',
    '00000000-0000-4000-8000-0000000000d1',
    'MEETING-002',
    'meeting',
    'Search review',
    'Decision: decommission Elasticsearch.'
  )
on conflict (id) do nothing;

insert into public.findings (
  id, project_id, type, title, summary, state, review_status, fingerprint, evidence_hash, origin
)
values
  (
    '00000000-0000-4000-8000-0000000000f1',
    '00000000-0000-4000-8000-0000000000d1',
    'outdated_doc',
    'Architecture still claims Elasticsearch',
    'ARCH-001 claims Elasticsearch while MEETING-002 removed it.',
    'conflicting',
    'pending',
    'fp-accept',
    'hash-accept',
    'rules'
  ),
  (
    '00000000-0000-4000-8000-0000000000f2',
    '00000000-0000-4000-8000-0000000000d1',
    'owner_mismatch',
    'Owner mismatch on ISSUE-001',
    'ISSUE-001 and TASK-001 name different owners.',
    'unknown',
    'pending',
    'fp-correct',
    'hash-correct',
    'rules'
  ),
  (
    '00000000-0000-4000-8000-0000000000f3',
    '00000000-0000-4000-8000-0000000000d1',
    'incomplete_work',
    'Issue closed without merged code',
    'ISSUE-003 is closed with no merged PR.',
    'partial',
    'pending',
    'fp-reject',
    'hash-reject',
    'rules'
  ),
  (
    '00000000-0000-4000-8000-0000000000f4',
    '00000000-0000-4000-8000-0000000000d1',
    'missing_rationale',
    'Sensitive change without rationale',
    'PR-004 changes auth with no explanation.',
    'conflicting',
    'pending',
    'fp-reopen',
    'hash-reopen',
    'rules'
  )
on conflict (id) do nothing;

insert into public.finding_records (finding_id, record_id, stance, label, position, excerpt)
values
  (
    '00000000-0000-4000-8000-0000000000f1',
    '00000000-0000-4000-8000-0000000000e1',
    'contradicts',
    'Document',
    0,
    'Elasticsearch is part of the architecture.'
  ),
  (
    '00000000-0000-4000-8000-0000000000f1',
    '00000000-0000-4000-8000-0000000000e2',
    'supports',
    'Discussion',
    1,
    'Decision: decommission Elasticsearch.'
  )
on conflict do nothing;

-- Act as the project owner.
select set_config(
  'request.jwt.claims',
  json_build_object('sub', '00000000-0000-4000-8000-0000000000a1')::text,
  true
);
set local role authenticated;

-- ---------------------------------------------------------------------------
-- Accept
-- ---------------------------------------------------------------------------

select lives_ok(
  $$select public.review_finding('00000000-0000-4000-8000-0000000000f1', 'accepted', 'Confirmed')$$,
  'the owner can accept a finding'
);

select is(
  (select review_status from public.findings where id = '00000000-0000-4000-8000-0000000000f1'),
  'accepted'::public.review_status,
  'accept sets review_status'
);

select is(
  (
    select human_state is null and human_summary is null and needs_rereview = false
    from public.findings
    where id = '00000000-0000-4000-8000-0000000000f1'
  ),
  true,
  'accept clears the human fields and the re-review flag'
);

select is(
  (select count(*)::int from public.reviews where finding_id = '00000000-0000-4000-8000-0000000000f1'),
  1,
  'accept appends exactly one review row'
);

-- ---------------------------------------------------------------------------
-- Correct: state only, summary only, both
-- ---------------------------------------------------------------------------

select lives_ok(
  $$select public.review_finding('00000000-0000-4000-8000-0000000000f2', 'corrected', null, null, 'partial')$$,
  'a state-only correction is accepted'
);

select is(
  (select human_state from public.findings where id = '00000000-0000-4000-8000-0000000000f2'),
  'partial'::public.evidence_state,
  'the state-only correction stores human_state'
);

select is(
  (
    select effective_state
    from public.v_reviewed_findings
    where id = '00000000-0000-4000-8000-0000000000f2'
  ),
  'partial'::public.evidence_state,
  'the view exposes the corrected state as effective_state'
);

select lives_ok(
  $$select public.review_finding(
      '00000000-0000-4000-8000-0000000000f3',
      'corrected',
      null,
      null,
      null,
      'The wording is right; the evidence is thin.'
    )$$,
  'a summary-only correction is accepted'
);

select is(
  (select human_summary from public.findings where id = '00000000-0000-4000-8000-0000000000f3'),
  'The wording is right; the evidence is thin.',
  'the summary-only correction stores human_summary'
);

select lives_ok(
  $$select public.review_finding(
      '00000000-0000-4000-8000-0000000000f2',
      'corrected',
      null,
      null,
      'unknown',
      'State and wording both needed a fix.'
    )$$,
  'both corrected values together are accepted'
);

select is(
  (
    select human_state = 'unknown'::public.evidence_state
       and human_summary = 'State and wording both needed a fix.'
    from public.findings
    where id = '00000000-0000-4000-8000-0000000000f2'
  ),
  true,
  'both corrected values are stored'
);

-- ---------------------------------------------------------------------------
-- Reject: without a reason must fail, with one must succeed
-- ---------------------------------------------------------------------------

select throws_ok(
  $$select public.review_finding('00000000-0000-4000-8000-0000000000f3', 'rejected')$$,
  'P0001',
  'invalid_review: Choose a reason for rejecting this finding.',
  'a rejection without a reason is refused'
);

select lives_ok(
  $$select public.review_finding('00000000-0000-4000-8000-0000000000f3', 'rejected', null, 'false_positive')$$,
  'a rejection with a reason is accepted'
);

select is(
  (select reason from public.reviews where finding_id = '00000000-0000-4000-8000-0000000000f3' order by created_at desc limit 1),
  'false_positive',
  'the rejection reason is stored on the review'
);

-- ---------------------------------------------------------------------------
-- Reopen and change between decisions
-- ---------------------------------------------------------------------------

select lives_ok(
  $$select public.review_finding('00000000-0000-4000-8000-0000000000f4', 'accepted')$$,
  'a finding can be accepted before reopening'
);

select lives_ok(
  $$select public.review_finding('00000000-0000-4000-8000-0000000000f4', 'pending')$$,
  'an accepted finding can be reopened'
);

select is(
  (
    select review_status = 'pending'::public.review_status
       and reviewed_at is null
       and reviewed_by is null
       and human_state is null
       and human_summary is null
    from public.findings
    where id = '00000000-0000-4000-8000-0000000000f4'
  ),
  true,
  'reopen clears the reviewed fields and keeps the finding pending'
);

select ok(
  (select count(*) >= 2 from public.reviews where finding_id = '00000000-0000-4000-8000-0000000000f4'),
  'reopen keeps the earlier review history'
);

select lives_ok(
  $$select public.review_finding('00000000-0000-4000-8000-0000000000f1', 'corrected', null, null, 'partial')$$,
  'an accepted finding can move directly to corrected'
);

-- ---------------------------------------------------------------------------
-- Stale hash and another user
-- ---------------------------------------------------------------------------

select throws_ok(
  $$select public.review_finding(
      '00000000-0000-4000-8000-0000000000f1',
      'rejected',
      null,
      'not_relevant',
      null,
      null,
      'hash-from-an-older-view'
    )$$,
  'P0001',
  'stale_finding',
  'a stale expected hash is refused'
);

select set_config(
  'request.jwt.claims',
  json_build_object('sub', '00000000-0000-4000-8000-0000000000b2')::text,
  true
);

select throws_ok(
  $$select public.review_finding('00000000-0000-4000-8000-0000000000f2', 'accepted')$$,
  'P0001',
  'invalid_review: You are not allowed to review this finding.',
  'another user cannot review someone else''s finding'
);

select set_config(
  'request.jwt.claims',
  json_build_object('sub', '00000000-0000-4000-8000-0000000000a1')::text,
  true
);

-- ---------------------------------------------------------------------------
-- The view returns only accepted and corrected findings, with effective values
-- ---------------------------------------------------------------------------

select is(
  (
    select array_agg(id order by id)
    from public.v_reviewed_findings
    where project_id = '00000000-0000-4000-8000-0000000000d1'
  ),
  array[
    '00000000-0000-4000-8000-0000000000f1'::uuid,
    '00000000-0000-4000-8000-0000000000f2'::uuid
  ],
  'v_reviewed_findings returns only non-resolved accepted or corrected findings'
);

select is(
  (
    select effective_summary
    from public.v_reviewed_findings
    where id = '00000000-0000-4000-8000-0000000000f2'
  ),
  'State and wording both needed a fix.',
  'the view exposes the corrected summary as effective_summary'
);

-- ---------------------------------------------------------------------------
-- apply_analysis keeps reviews; an evidence change resets to pending
-- ---------------------------------------------------------------------------

insert into public.analysis_runs (id, project_id, status)
values (
  '00000000-0000-4000-8000-0000000000a9',
  '00000000-0000-4000-8000-0000000000d1',
  'running'
);

select lives_ok(
  $$select public.apply_analysis(
      '00000000-0000-4000-8000-0000000000d1',
      '00000000-0000-4000-8000-0000000000a9',
      '[]'::jsonb,
      'rules'
    )$$,
  'apply_analysis runs over the project'
);

select is(
  (select count(*)::int from public.reviews where finding_id = '00000000-0000-4000-8000-0000000000f1'),
  2,
  're-running analysis keeps the review rows'
);

-- Simulate what apply_analysis does when a finding's evidence changed: the
-- finding returns to pending and the trigger clears the stale human fields.
update public.findings
set evidence_hash = 'hash-after-evidence-change',
    review_status = 'pending',
    needs_rereview = true
where id = '00000000-0000-4000-8000-0000000000f1';

select is(
  (
    select review_status = 'pending'::public.review_status
       and needs_rereview = true
       and human_state is null
       and human_summary is null
       and reviewed_at is null
       and reviewed_by is null
    from public.findings
    where id = '00000000-0000-4000-8000-0000000000f1'
  ),
  true,
  'an evidence change resets to pending and clears the human fields'
);

select is(
  (select count(*)::int from public.reviews where finding_id = '00000000-0000-4000-8000-0000000000f1'),
  2,
  'an evidence change keeps the review history'
);

-- A corrected finding loses its human values when its evidence changes too.
update public.findings
set evidence_hash = 'hash-correct-changed',
    review_status = 'pending',
    needs_rereview = true
where id = '00000000-0000-4000-8000-0000000000f2';

select is(
  (
    select human_state is null and human_summary is null
    from public.findings
    where id = '00000000-0000-4000-8000-0000000000f2'
  ),
  true,
  'a changed corrected finding clears its human values'
);

select * from finish();

rollback;
