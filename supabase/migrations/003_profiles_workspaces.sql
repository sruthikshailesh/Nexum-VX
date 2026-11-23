-- 003_profiles_workspaces.sql
-- UI-2: profiles, multi-workspace support (kind, slug, updated_at).
-- Idempotent: safe to re-run.

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  handle text unique,
  avatar_url text,
  github_username text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using (id = auth.uid());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles
  for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- Backfill profiles for existing users.
insert into public.profiles (id, display_name, handle, created_at)
select
  u.id,
  coalesce(
    nullif(u.raw_user_meta_data ->> 'display_name', ''),
    nullif(u.raw_user_meta_data ->> 'full_name', ''),
    split_part(u.email, '@', 1)
  ),
  null,
  now()
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;

-- Make handles unique with a numeric suffix where missing.
do $$
declare
  rec record;
  base text;
  candidate text;
  suffix int;
begin
  for rec in select id, display_name from public.profiles where handle is null loop
    base := lower(regexp_replace(coalesce(rec.display_name, 'user'), '[^a-zA-Z0-9]+', '', 'g'));
    if base = '' then
      base := 'user';
    end if;
    candidate := base;
    suffix := 1;
    while exists (select 1 from public.profiles where handle = candidate and id <> rec.id) loop
      candidate := base || suffix::text;
      suffix := suffix + 1;
    end loop;
    update public.profiles set handle = candidate where id = rec.id;
  end loop;
end $$;

-- Trigger function to create a profile on new auth user.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base text;
  candidate text;
  suffix int;
begin
  base := lower(regexp_replace(
    coalesce(
      nullif(new.raw_user_meta_data ->> 'display_name', ''),
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      split_part(new.email, '@', 1)
    ),
    '[^a-zA-Z0-9]+', '', 'g'
  ));
  if base = '' then
    base := 'user';
  end if;
  candidate := base;
  suffix := 1;
  while exists (select 1 from public.profiles where handle = candidate) loop
    candidate := base || suffix::text;
    suffix := suffix + 1;
  end loop;

  insert into public.profiles (id, display_name, handle, created_at)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'display_name', ''),
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      split_part(new.email, '@', 1)
    ),
    candidate,
    now()
  )
  on conflict (id) do nothing;

  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- workspaces: kind, slug, updated_at
-- ---------------------------------------------------------------------------
alter table public.workspaces
  add column if not exists kind text not null default 'personal';

alter table public.workspaces
  add column if not exists slug text;

alter table public.workspaces
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'workspaces_kind_check'
  ) then
    alter table public.workspaces
      add constraint workspaces_kind_check check (kind in ('personal', 'team'));
  end if;
end $$;

-- Backfill updated_at for existing rows.
update public.workspaces set updated_at = coalesce(updated_at, created_at, now()) where updated_at is null;
