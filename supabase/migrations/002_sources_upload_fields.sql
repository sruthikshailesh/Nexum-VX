-- NEXUM — Phase 3: upload metadata on sources.
-- Idempotent: safe to re-run. RLS is unchanged; the existing sources and
-- records policies already scope these rows to the project owner.

alter table public.sources
  add column if not exists file_name text,
  add column if not exists mime text,
  add column if not exists size_bytes bigint,
  add column if not exists record_count integer not null default 0,
  add column if not exists error text;

create index if not exists sources_project_id_name_idx
  on public.sources (project_id, name);

notify pgrst, 'reload schema';
