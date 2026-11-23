-- NEXUM — Phase 3: upload metadata on sources, unique refs and API grants.
-- Idempotent: safe to re-run. Run after 001–005.
--
-- 002_sources_upload_fields.sql already adds these columns on a fresh database;
-- this migration reconciles databases where it was skipped and adds the grants
-- the ingest path needs. RLS is unchanged: every row stays scoped to the project
-- owner through the existing sources/records policies.
--
-- sources.status is plain text, so 'importing' | 'ready' | 'failed' need no
-- enum change.

alter table public.sources
  add column if not exists file_name text,
  add column if not exists mime text,
  add column if not exists size_bytes bigint,
  add column if not exists record_count integer not null default 0,
  add column if not exists error text;

alter table public.sources alter column status set default 'ready';

create index if not exists sources_project_id_name_idx
  on public.sources (project_id, name);

-- Records are upserted with onConflict "project_id,ref_id", so the unique index
-- must exist. Fail loudly instead of silently skipping when duplicates remain.
do $$
declare
  duplicate_groups integer;
begin
  select count(*) into duplicate_groups
  from (
    select project_id, ref_id
    from public.records
    where ref_id is not null
    group by project_id, ref_id
    having count(*) > 1
  ) as duplicates;

  if duplicate_groups > 0 then
    raise exception 'Found % duplicate (project_id, ref_id) group(s) in public.records. Resolve duplicates before applying this migration.', duplicate_groups;
  end if;

  create unique index if not exists records_project_id_ref_id_key
    on public.records (project_id, ref_id);
end $$;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

notify pgrst, 'reload schema';
