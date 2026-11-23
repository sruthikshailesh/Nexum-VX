-- 010_documents_versions.sql
-- Phase 7: versioned outputs (developer handover, feature briefs, agent context)
-- Idempotent. Run in the Supabase SQL editor after 009_review_workflow.sql.
-- Does not change the engine, review functions or AI code.

-- ---------------------------------------------------------------------------
-- 1. documents: versioning, provenance and approval
-- ---------------------------------------------------------------------------

alter table public.documents
  add column if not exists version integer not null default 1,
  add column if not exists previous_version_id uuid references public.documents(id) on delete set null,
  add column if not exists source_hash text,
  add column if not exists stats jsonb not null default '{}'::jsonb,
  add column if not exists included_finding_ids uuid[] not null default '{}'::uuid[],
  add column if not exists generated_at timestamptz not null default now(),
  add column if not exists edited boolean not null default false,
  add column if not exists approved_by uuid,
  add column if not exists approved_at timestamptz,
  add column if not exists approval_note text,
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists superseded boolean not null default false;

-- Existing rows all default to version 1. Renumber duplicates before the
-- unique index so the migration is safe on a project that already has more
-- than one document of the same kind.
with ranked as (
  select id,
         row_number() over (partition by project_id, kind order by created_at, id) as rn
  from public.documents
)
update public.documents d
set version = r.rn
from ranked r
where d.id = r.id
  and d.version is distinct from r.rn;

create unique index if not exists documents_project_kind_version_key
  on public.documents (project_id, kind, version);

create index if not exists documents_project_kind_idx
  on public.documents (project_id, kind, version desc);

-- Keep updated_at current without requiring every writer to set it.
create or replace function public.documents_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists documents_set_updated_at on public.documents;
create trigger documents_set_updated_at
  before update on public.documents
  for each row
  execute function public.documents_set_updated_at();

-- Approved documents are immutable: a correction is a new version.
create or replace function public.documents_approved_immutable()
returns trigger
language plpgsql
as $$
begin
  if old.status = 'accepted'
     and (new.content is distinct from old.content or new.title is distinct from old.title) then
    raise exception 'invalid_document: Approved documents cannot be edited. Generate a new version instead.'
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists documents_approved_immutable on public.documents;
create trigger documents_approved_immutable
  before update on public.documents
  for each row
  execute function public.documents_approved_immutable();

-- ---------------------------------------------------------------------------
-- 2. approve_document: approve a draft and supersede the older accepted version
-- ---------------------------------------------------------------------------

drop function if exists public.approve_document(uuid, text);

create or replace function public.approve_document(
  p_document_id uuid,
  p_note text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_document public.documents%rowtype;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  select * into v_document
  from public.documents
  where id = p_document_id
  for update;

  if not found then
    raise exception 'invalid_document: This document no longer exists.'
      using errcode = 'P0001';
  end if;

  if not public.is_project_owner(v_document.project_id) then
    raise exception 'invalid_document: You are not allowed to approve this document.'
      using errcode = 'P0001';
  end if;

  if v_document.status <> 'draft' then
    raise exception 'invalid_document: Only drafts can be approved.'
      using errcode = 'P0001';
  end if;

  -- One accepted version per project and kind.
  update public.documents
  set superseded = true
  where project_id = v_document.project_id
    and kind = v_document.kind
    and status = 'accepted'
    and id <> v_document.id;

  update public.documents
  set status = 'accepted',
      approved_by = auth.uid(),
      approved_at = now(),
      approval_note = v_note,
      superseded = false
  where id = p_document_id
  returning * into v_document;

  return jsonb_build_object(
    'document_id', v_document.id,
    'kind', v_document.kind,
    'version', v_document.version,
    'status', v_document.status,
    'approved_at', v_document.approved_at,
    'approval_note', v_document.approval_note
  );
end;
$$;

revoke all on function public.approve_document(uuid, text) from public;
grant execute on function public.approve_document(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Grants and schema reload
-- ---------------------------------------------------------------------------

grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------------
-- SQL to run: just this file (supabase/migrations/010_documents_versions.sql).
-- ---------------------------------------------------------------------------
