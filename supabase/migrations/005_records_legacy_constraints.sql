-- NEXUM — Phase 5: relax legacy constraints that block demo imports
-- Idempotent: safe to re-run. Does not drop columns, tables, policies, or data.
-- Run after 001_core_schema.sql and 003_schema_reconciliation.sql.

-- 1. Drop NOT NULL on legacy records columns (if they exist)
do $$
declare
  col text;
begin
  foreach col in array array['external_id', 'content', 'record_date', 'refs', 'blocked_by'] loop
    begin
      execute format('alter table public.records alter column %I drop not null', col);
    exception when undefined_column then
      null;
    end;
  end loop;
end $$;

-- 2. Backfill and default legacy/canonical columns that may be null
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'records' and column_name = 'external_id') then
    update public.records set external_id = coalesce(external_id, ref_id::text) where external_id is null;
  end if;

  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'records' and column_name = 'content') then
    update public.records set content = coalesce(content, body) where content is null;
  end if;

  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'records' and column_name = 'record_date') then
    update public.records set record_date = coalesce(record_date, occurred_at::date) where record_date is null;
  end if;

  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'records' and column_name = 'updated_at') then
    update public.records set updated_at = coalesce(updated_at, created_at, now()) where updated_at is null;
    alter table public.records alter column updated_at set default now();
  end if;

  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'records' and column_name = 'metadata') then
    update public.records set metadata = '{}'::jsonb where metadata is null;
    alter table public.records alter column metadata set default '{}'::jsonb;
  end if;
end $$;

-- 2b. Drop legacy CHECK constraints on records (status/type) that block demo data
do $$
declare
  r record;
begin
  for r in
    select conname
    from pg_constraint
    where conrelid = 'public.records'::regclass
      and contype = 'c'
      and (pg_get_constraintdef(oid) ilike '%status%' or pg_get_constraintdef(oid) ilike '%type%')
  loop
    execute format('alter table public.records drop constraint %I', r.conname);
  end loop;
end $$;

-- 3. Ensure the unique index required by demo imports and analysis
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

notify pgrst, 'reload schema';
