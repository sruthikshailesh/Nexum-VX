-- supabase/tests/documents_check.sql
-- Database checks for versioned outputs (010_documents_versions.sql).
--
-- Run with:  supabase test db  (needs the pgTAP extension)
-- Creates its own workspace, project and documents, runs as the authenticated
-- role, and rolls everything back.
--
-- Covers: version uniqueness, approve only drafts, approved content/title
-- immutability, superseding an older accepted version, approval metadata,
-- defaults for stats and included findings, and another user being unable to
-- read or approve someone else's documents.

begin;

create extension if not exists pgtap;

select plan(19);

-- ---------------------------------------------------------------------------
-- Fixtures. Two auth users so ownership can be checked.
-- ---------------------------------------------------------------------------

insert into auth.users (id, email)
values
  ('00000000-0000-4000-8000-0000000001a1', 'documents-a@example.test'),
  ('00000000-0000-4000-8000-0000000001b2', 'documents-b@example.test')
on conflict (id) do nothing;

insert into public.workspaces (id, owner_id, name, kind)
values (
  '00000000-0000-4000-8000-0000000001c1',
  '00000000-0000-4000-8000-0000000001a1',
  'Document checks',
  'personal'
)
on conflict (id) do nothing;

insert into public.projects (id, workspace_id, name)
values (
  '00000000-0000-4000-8000-0000000001d1',
  '00000000-0000-4000-8000-0000000001c1',
  'Document checks project'
)
on conflict (id) do nothing;

insert into public.documents (id, project_id, kind, title, content, status, version, source_hash)
values (
  '00000000-0000-4000-8000-0000000001e1',
  '00000000-0000-4000-8000-0000000001d1',
  'handover',
  'Developer handover: Document checks project',
  '# Developer handover',
  'draft',
  1,
  'hash-v1'
)
on conflict (id) do nothing;

select set_config(
  'request.jwt.claims',
  json_build_object('sub', '00000000-0000-4000-8000-0000000001a1')::text,
  true
);
set local role authenticated;

-- ---------------------------------------------------------------------------
-- approve_document: drafts only, and approval metadata
-- ---------------------------------------------------------------------------

select lives_ok(
  $$select public.approve_document(
      '00000000-0000-4000-8000-0000000001e1',
      'Reviewed by the owner'
    )$$,
  'the owner can approve a draft'
);

select is(
  (select status from public.documents where id = '00000000-0000-4000-8000-0000000001e1'),
  'accepted'::public.doc_status,
  'approval sets the status to accepted'
);

select is(
  (
    select approved_by
    from public.documents
    where id = '00000000-0000-4000-8000-0000000001e1'
  ),
  '00000000-0000-4000-8000-0000000001a1'::uuid,
  'approval records the approver'
);

select is(
  (
    select approval_note
    from public.documents
    where id = '00000000-0000-4000-8000-0000000001e1'
  ),
  'Reviewed by the owner',
  'approval stores the note'
);

select is(
  (
    select approved_at is not null and superseded = false
    from public.documents
    where id = '00000000-0000-4000-8000-0000000001e1'
  ),
  true,
  'approval records a timestamp and leaves the version current'
);

select throws_ok(
  $$select public.approve_document('00000000-0000-4000-8000-0000000001e1')$$,
  'P0001',
  'invalid_document: Only drafts can be approved.',
  'an approved document cannot be approved again'
);

-- ---------------------------------------------------------------------------
-- Approved documents are immutable
-- ---------------------------------------------------------------------------

select throws_ok(
  $$update public.documents
    set content = 'Changed after approval'
    where id = '00000000-0000-4000-8000-0000000001e1'$$,
  'P0001',
  'invalid_document: Approved documents cannot be edited. Generate a new version instead.',
  'an approved document rejects content edits'
);

select throws_ok(
  $$update public.documents
    set title = 'Renamed after approval'
    where id = '00000000-0000-4000-8000-0000000001e1'$$,
  'P0001',
  'invalid_document: Approved documents cannot be edited. Generate a new version instead.',
  'an approved document rejects title edits'
);

-- ---------------------------------------------------------------------------
-- Versions and superseding
-- ---------------------------------------------------------------------------

select lives_ok(
  $$insert into public.documents (
      id, project_id, kind, title, content, status, version, previous_version_id, source_hash
    ) values (
      '00000000-0000-4000-8000-0000000001e2',
      '00000000-0000-4000-8000-0000000001d1',
      'handover',
      'Developer handover: Document checks project',
      '# Developer handover v2',
      'draft',
      2,
      '00000000-0000-4000-8000-0000000001e1',
      'hash-v2'
    )$$,
  'a second version can be stored'
);

select is(
  (select version from public.documents where id = '00000000-0000-4000-8000-0000000001e2'),
  2,
  'the second version keeps its explicit version number'
);

select throws_ok(
  $$insert into public.documents (id, project_id, kind, title, status, version)
    values (
      '00000000-0000-4000-8000-0000000001e3',
      '00000000-0000-4000-8000-0000000001d1',
      'handover',
      'Duplicate version',
      'draft',
      2
    )$$,
  '23505',
  null,
  'version is unique per project and kind'
);

select lives_ok(
  $$select public.approve_document('00000000-0000-4000-8000-0000000001e2')$$,
  'the new draft can be approved'
);

select is(
  (select superseded from public.documents where id = '00000000-0000-4000-8000-0000000001e1'),
  true,
  'approving a newer version supersedes the older accepted version'
);

select is(
  (select superseded from public.documents where id = '00000000-0000-4000-8000-0000000001e2'),
  false,
  'the newly approved version is current'
);

-- ---------------------------------------------------------------------------
-- Defaults
-- ---------------------------------------------------------------------------

select is(
  (select stats from public.documents where id = '00000000-0000-4000-8000-0000000001e2'),
  '{}'::jsonb,
  'stats default to an empty object'
);

select is(
  (select included_finding_ids from public.documents where id = '00000000-0000-4000-8000-0000000001e2'),
  '{}'::uuid[],
  'included_finding_ids default to an empty array'
);

select ok(
  has_function_privilege(
    'authenticated',
    'public.approve_document(uuid,text)',
    'execute'
  ),
  'authenticated users can execute approve_document'
);

-- ---------------------------------------------------------------------------
-- Another user: no reads, no approvals
-- ---------------------------------------------------------------------------

select set_config(
  'request.jwt.claims',
  json_build_object('sub', '00000000-0000-4000-8000-0000000001b2')::text,
  true
);

select is(
  (select count(*)::int from public.documents),
  0,
  'another user cannot read someone else''s documents'
);

select throws_ok(
  $$select public.approve_document('00000000-0000-4000-8000-0000000001e2')$$,
  'P0001',
  'invalid_document: This document no longer exists.',
  'another user cannot approve someone else''s document'
);

select * from finish();

rollback;
