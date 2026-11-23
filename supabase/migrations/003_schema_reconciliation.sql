-- NEXUM — Phase 3 schema reconciliation for legacy databases
-- Idempotent: safe to re-run. Does not drop columns, tables, policies, or data.
-- Run before 004_analysis.sql.

-- ---------------------------------------------------------------------------
-- 1. Canonical sources columns
-- ---------------------------------------------------------------------------
alter table public.sources add column if not exists kind text;
alter table public.sources add column if not exists name text;
alter table public.sources add column if not exists status text;
alter table public.sources add column if not exists file_name text;
alter table public.sources add column if not exists mime text;
alter table public.sources add column if not exists size_bytes bigint;
alter table public.sources add column if not exists record_count integer;
alter table public.sources add column if not exists error text;

-- ---------------------------------------------------------------------------
-- 2. Canonical records columns
-- ---------------------------------------------------------------------------
alter table public.records add column if not exists ref_id text;
alter table public.records add column if not exists body text;
alter table public.records add column if not exists occurred_at timestamptz;
alter table public.records add column if not exists metadata jsonb default '{}'::jsonb;
alter table public.records add column if not exists updated_at timestamptz default now();

-- ---------------------------------------------------------------------------
-- 3. Convert legacy text columns to canonical enum/jsonb types when needed
-- ---------------------------------------------------------------------------
do $$
begin
  -- Keep public.records.type as TEXT. Do not convert it to public.record_type.

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'records'
      and column_name = 'metadata' and data_type = 'text'
  ) then
    alter table public.records
      alter column metadata type jsonb
      using (metadata::jsonb);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Relax legacy NOT NULL / CHECK constraints on sources
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select conname
    from pg_constraint
    where conrelid = 'public.sources'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%format%'
  loop
    execute format('alter table public.sources drop constraint %I', r.conname);
  end loop;

  begin
    alter table public.sources alter column filename drop not null;
  exception when undefined_column then
    null;
  end;

  begin
    alter table public.sources alter column format drop not null;
  exception when undefined_column then
    null;
  end;
end $$;

-- ---------------------------------------------------------------------------
-- 5. Backfill sources from legacy columns
-- ---------------------------------------------------------------------------
do $$
declare
  has_filename boolean;
begin
  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'sources' and column_name = 'filename'
  ) into has_filename;

  if has_filename then
    update public.sources
    set name = coalesce(name, filename, 'legacy source'),
        file_name = coalesce(file_name, filename),
        status = coalesce(status, 'ready'),
        kind = coalesce(kind, 'upload'),
        record_count = coalesce(record_count, 0)
    where name is null
       or kind is null
       or status is null
       or record_count is null;
  else
    update public.sources
    set name = coalesce(name, 'legacy source'),
        status = coalesce(status, 'ready'),
        kind = coalesce(kind, 'upload'),
        record_count = coalesce(record_count, 0)
    where name is null
       or kind is null
       or status is null
       or record_count is null;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 6. Backfill records from legacy columns
-- ---------------------------------------------------------------------------
do $$
declare
  has_content boolean;
  has_record_date boolean;
  has_external_id boolean;
  has_refs boolean;
  has_blocked_by boolean;
  refs_type text;
  blocked_type text;
begin
  select exists (select 1 from information_schema.columns where table_schema='public' and table_name='records' and column_name='content') into has_content;
  select exists (select 1 from information_schema.columns where table_schema='public' and table_name='records' and column_name='record_date') into has_record_date;
  select exists (select 1 from information_schema.columns where table_schema='public' and table_name='records' and column_name='external_id') into has_external_id;
  select exists (select 1 from information_schema.columns where table_schema='public' and table_name='records' and column_name='refs') into has_refs;
  select exists (select 1 from information_schema.columns where table_schema='public' and table_name='records' and column_name='blocked_by') into has_blocked_by;

  if has_content then
    execute 'update public.records set body = coalesce(body, content) where body is null';
  end if;

  if has_record_date then
    execute 'update public.records set occurred_at = coalesce(occurred_at, record_date::timestamptz) where occurred_at is null';
  end if;

  if has_external_id then
    execute 'update public.records set ref_id = coalesce(ref_id, external_id::text) where ref_id is null';
  end if;

  if has_refs then
    select data_type into refs_type
    from information_schema.columns
    where table_schema = 'public' and table_name = 'records' and column_name = 'refs';

    if refs_type = 'ARRAY' then
      execute $sql$update public.records
        set metadata = coalesce(metadata, '{}'::jsonb) ||
          jsonb_build_object('related', coalesce(to_jsonb(refs), '[]'::jsonb))
        where metadata is null or not (metadata ? 'related')$sql$;
    elsif refs_type = 'jsonb' then
      execute $sql$update public.records
        set metadata = coalesce(metadata, '{}'::jsonb) ||
          jsonb_build_object('related', coalesce(refs, '[]'::jsonb))
        where metadata is null or not (metadata ? 'related')$sql$;
    elsif refs_type = 'text' then
      execute $sql$update public.records
        set metadata = coalesce(metadata, '{}'::jsonb) ||
          jsonb_build_object('related', jsonb_build_array(refs))
        where metadata is null or not (metadata ? 'related')$sql$;
    else
      execute 'update public.records set metadata = coalesce(metadata, ''{}''::jsonb) where metadata is null';
    end if;
  end if;

  if has_blocked_by then
    select data_type into blocked_type
    from information_schema.columns
    where table_schema = 'public' and table_name = 'records' and column_name = 'blocked_by';

    if blocked_type = 'ARRAY' then
      execute $sql$update public.records
        set metadata = coalesce(metadata, '{}'::jsonb) ||
          jsonb_build_object('blocked_by', coalesce(to_jsonb(blocked_by), '[]'::jsonb))
        where metadata is null or not (metadata ? 'blocked_by')$sql$;
    elsif blocked_type = 'jsonb' then
      execute $sql$update public.records
        set metadata = coalesce(metadata, '{}'::jsonb) ||
          jsonb_build_object('blocked_by', coalesce(blocked_by, '[]'::jsonb))
        where metadata is null or not (metadata ? 'blocked_by')$sql$;
    elsif blocked_type = 'text' then
      execute $sql$update public.records
        set metadata = coalesce(metadata, '{}'::jsonb) ||
          jsonb_build_object('blocked_by', jsonb_build_array(blocked_by))
        where metadata is null or not (metadata ? 'blocked_by')$sql$;
    else
      execute 'update public.records set metadata = coalesce(metadata, ''{}''::jsonb) where metadata is null';
    end if;
  end if;

  -- Last-resort ref_id backfill, before title uses ref_id.
  if has_external_id then
    execute 'update public.records set ref_id = coalesce(ref_id, external_id::text, id::text) where ref_id is null';
  else
    execute 'update public.records set ref_id = coalesce(ref_id, id::text) where ref_id is null';
  end if;

  -- Defaults for rows that still lack canonical values.
  execute 'update public.records set title = coalesce(title, ref_id, ''Untitled'') where title is null';
  execute 'update public.records set type = ''document'' where type is null';
  execute 'update public.records set metadata = ''{}''::jsonb where metadata is null';
  execute 'update public.records set updated_at = coalesce(updated_at, created_at, now()) where updated_at is null';
end $$;

-- ---------------------------------------------------------------------------
-- 7. Enforce canonical NOT NULL constraints and defaults after backfill
-- ---------------------------------------------------------------------------
alter table public.sources alter column kind set default 'upload';
alter table public.sources alter column status set default 'ready';
alter table public.sources alter column record_count set default 0;
alter table public.sources alter column name set not null;
alter table public.sources alter column kind set not null;
alter table public.sources alter column status set not null;
alter table public.records alter column metadata set default '{}'::jsonb;
alter table public.records alter column updated_at set default now();
alter table public.records alter column title set not null;
alter table public.records alter column type set not null;
alter table public.records alter column metadata set not null;
alter table public.records alter column updated_at set not null;

-- ---------------------------------------------------------------------------
-- 8. Indexes used by the application
-- ---------------------------------------------------------------------------
create index if not exists sources_project_id_name_idx
  on public.sources (project_id, name);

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
    raise exception 'Found % duplicate (project_id, ref_id) group(s) in public.records. NEXUM requires the unique index records_project_id_ref_id_key for demo imports and analysis. Resolve duplicates before applying this migration.', duplicate_groups;
  end if;

  create unique index if not exists records_project_id_ref_id_key
    on public.records (project_id, ref_id);
end $$;

-- ---------------------------------------------------------------------------
-- 9. updated_at trigger
-- ---------------------------------------------------------------------------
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

notify pgrst, 'reload schema';
