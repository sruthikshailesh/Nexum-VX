-- NEXUM — Phase 1 core schema
-- Claim -> evidence -> source -> state -> human review.
--
-- Safe to re-run: every object is created conditionally, policies are dropped and
-- recreated, and the helper function is replaced.
--
-- Run this in the Supabase SQL editor (it runs as the database owner).

-- gen_random_uuid() is built into PostgreSQL 13+, so no extension is needed.

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

do $$
begin
  if not exists (
    select 1 from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typname = 'evidence_state'
  ) then
    create type public.evidence_state as enum ('verified', 'partial', 'conflicting', 'unknown');
  end if;

  if not exists (
    select 1 from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typname = 'record_type'
  ) then
    create type public.record_type as enum ('document', 'meeting', 'issue', 'task', 'pr', 'commit');
  end if;

  if not exists (
    select 1 from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typname = 'source_kind'
  ) then
    create type public.source_kind as enum ('upload', 'github');
  end if;

  if not exists (
    select 1 from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typname = 'claim_kind'
  ) then
    create type public.claim_kind as enum ('technical', 'business', 'decision');
  end if;

  if not exists (
    select 1 from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typname = 'evidence_stance'
  ) then
    create type public.evidence_stance as enum ('supports', 'contradicts', 'mentions');
  end if;

  if not exists (
    select 1 from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typname = 'finding_type'
  ) then
    create type public.finding_type as enum (
      'outdated_doc',
      'owner_mismatch',
      'blocked_dependency',
      'missing_rationale',
      'incomplete_work',
      'other'
    );
  end if;

  if not exists (
    select 1 from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typname = 'review_status'
  ) then
    create type public.review_status as enum ('pending', 'accepted', 'corrected', 'rejected');
  end if;

  if not exists (
    select 1 from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typname = 'doc_kind'
  ) then
    create type public.doc_kind as enum ('feature_doc', 'handover', 'agent_context');
  end if;

  if not exists (
    select 1 from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typname = 'doc_status'
  ) then
    create type public.doc_status as enum ('draft', 'accepted');
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null,
  description text,
  created_at timestamptz not null default now()
);

create table if not exists public.sources (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  kind public.source_kind not null,
  name text not null,
  origin_url text,
  status text not null default 'ready',
  created_at timestamptz not null default now()
);

create table if not exists public.records (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  source_id uuid references public.sources (id) on delete set null,
  ref_id text,
  type public.record_type not null,
  title text not null,
  body text,
  status text,
  owner text,
  occurred_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.claims (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  statement text not null,
  kind public.claim_kind not null,
  subject text,
  state public.evidence_state not null default 'unknown',
  created_at timestamptz not null default now()
);

create table if not exists public.evidence (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references public.claims (id) on delete cascade,
  record_id uuid not null references public.records (id) on delete cascade,
  stance public.evidence_stance not null,
  excerpt text,
  created_at timestamptz not null default now()
);

create table if not exists public.findings (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  type public.finding_type not null,
  title text not null,
  summary text,
  state public.evidence_state not null,
  recommended_action text,
  review_status public.review_status not null default 'pending',
  created_at timestamptz not null default now()
);

create table if not exists public.finding_records (
  finding_id uuid not null references public.findings (id) on delete cascade,
  record_id uuid not null references public.records (id) on delete cascade,
  note text,
  created_at timestamptz not null default now(),
  primary key (finding_id, record_id)
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  finding_id uuid not null references public.findings (id) on delete cascade,
  reviewer_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  decision public.review_status not null,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  kind public.doc_kind not null,
  title text not null,
  content text,
  status public.doc_status not null default 'draft',
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Indexes (every foreign key, plus records by project and type)
-- ---------------------------------------------------------------------------

-- One workspace per owner in Phase 1. This also makes the client-side
-- "create my workspace once" race safe: a duplicate insert hits 23505.
create unique index if not exists workspaces_owner_id_key on public.workspaces (owner_id);
create index if not exists projects_workspace_id_idx on public.projects (workspace_id);
create index if not exists sources_project_id_idx on public.sources (project_id);
create index if not exists records_project_id_idx on public.records (project_id);
create index if not exists records_source_id_idx on public.records (source_id);
create index if not exists records_project_id_type_idx on public.records (project_id, type);
create index if not exists claims_project_id_idx on public.claims (project_id);
create index if not exists evidence_claim_id_idx on public.evidence (claim_id);
create index if not exists evidence_record_id_idx on public.evidence (record_id);
create index if not exists findings_project_id_idx on public.findings (project_id);
create index if not exists finding_records_record_id_idx on public.finding_records (record_id);
create index if not exists reviews_finding_id_idx on public.reviews (finding_id);
create index if not exists reviews_reviewer_id_idx on public.reviews (reviewer_id);
create index if not exists documents_project_id_idx on public.documents (project_id);

-- Referential refs are unique inside a project (e.g. ISSUE-005).
create unique index if not exists records_project_id_ref_id_key
  on public.records (project_id, ref_id);

-- ---------------------------------------------------------------------------
-- Ownership helper
-- ---------------------------------------------------------------------------

-- SECURITY DEFINER so the check can read workspaces/projects regardless of the
-- caller's row level security, without recursing through project policies.
create or replace function public.is_project_owner(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.projects p
    join public.workspaces w on w.id = p.workspace_id
    where p.id = p_project_id
      and w.owner_id = auth.uid()
  );
$$;

revoke all on function public.is_project_owner(uuid) from public;
grant execute on function public.is_project_owner(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.workspaces enable row level security;
alter table public.projects enable row level security;
alter table public.sources enable row level security;
alter table public.records enable row level security;
alter table public.claims enable row level security;
alter table public.evidence enable row level security;
alter table public.findings enable row level security;
alter table public.finding_records enable row level security;
alter table public.reviews enable row level security;
alter table public.documents enable row level security;

-- workspaces: only the owner's rows, for every command.
drop policy if exists "workspaces_select_own" on public.workspaces;
create policy "workspaces_select_own" on public.workspaces
  for select to authenticated
  using (owner_id = auth.uid());

drop policy if exists "workspaces_insert_own" on public.workspaces;
create policy "workspaces_insert_own" on public.workspaces
  for insert to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "workspaces_update_own" on public.workspaces;
create policy "workspaces_update_own" on public.workspaces
  for update to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "workspaces_delete_own" on public.workspaces;
create policy "workspaces_delete_own" on public.workspaces
  for delete to authenticated
  using (owner_id = auth.uid());

-- projects: read/update/delete through workspace ownership; inserts may only
-- target a workspace the caller owns.
--
-- This check reads the row's own workspace_id rather than calling
-- is_project_owner(id): INSERT ... RETURNING evaluates the SELECT policy against
-- the new row, and the helper's subquery cannot see a row inserted by the same
-- command.
drop policy if exists "projects_select_owner" on public.projects;
create policy "projects_select_owner" on public.projects
  for select to authenticated
  using (
    exists (
      select 1 from public.workspaces w
      where w.id = projects.workspace_id and w.owner_id = auth.uid()
    )
  );

drop policy if exists "projects_insert_owner" on public.projects;
create policy "projects_insert_owner" on public.projects
  for insert to authenticated
  with check (
    exists (
      select 1 from public.workspaces w
      where w.id = workspace_id and w.owner_id = auth.uid()
    )
  );

drop policy if exists "projects_update_owner" on public.projects;
create policy "projects_update_owner" on public.projects
  for update to authenticated
  using (public.is_project_owner(id))
  with check (
    exists (
      select 1 from public.workspaces w
      where w.id = workspace_id and w.owner_id = auth.uid()
    )
  );

drop policy if exists "projects_delete_owner" on public.projects;
create policy "projects_delete_owner" on public.projects
  for delete to authenticated
  using (public.is_project_owner(id));

-- Project-scoped tables: full access only through project ownership.
drop policy if exists "sources_project_owner" on public.sources;
create policy "sources_project_owner" on public.sources
  for all to authenticated
  using (public.is_project_owner(project_id))
  with check (public.is_project_owner(project_id));

drop policy if exists "records_project_owner" on public.records;
create policy "records_project_owner" on public.records
  for all to authenticated
  using (public.is_project_owner(project_id))
  with check (public.is_project_owner(project_id));

drop policy if exists "claims_project_owner" on public.claims;
create policy "claims_project_owner" on public.claims
  for all to authenticated
  using (public.is_project_owner(project_id))
  with check (public.is_project_owner(project_id));

drop policy if exists "findings_project_owner" on public.findings;
create policy "findings_project_owner" on public.findings
  for all to authenticated
  using (public.is_project_owner(project_id))
  with check (public.is_project_owner(project_id));

drop policy if exists "documents_project_owner" on public.documents;
create policy "documents_project_owner" on public.documents
  for all to authenticated
  using (public.is_project_owner(project_id))
  with check (public.is_project_owner(project_id));

-- evidence: through the claim's project.
drop policy if exists "evidence_project_owner" on public.evidence;
create policy "evidence_project_owner" on public.evidence
  for all to authenticated
  using (
    exists (
      select 1 from public.claims c
      where c.id = evidence.claim_id and public.is_project_owner(c.project_id)
    )
  )
  with check (
    exists (
      select 1 from public.claims c
      where c.id = evidence.claim_id and public.is_project_owner(c.project_id)
    )
  );

-- finding_records: through the finding's project.
drop policy if exists "finding_records_project_owner" on public.finding_records;
create policy "finding_records_project_owner" on public.finding_records
  for all to authenticated
  using (
    exists (
      select 1 from public.findings f
      where f.id = finding_records.finding_id and public.is_project_owner(f.project_id)
    )
  )
  with check (
    exists (
      select 1 from public.findings f
      where f.id = finding_records.finding_id and public.is_project_owner(f.project_id)
    )
  );

-- reviews: through the finding's project.
drop policy if exists "reviews_project_owner" on public.reviews;
create policy "reviews_project_owner" on public.reviews
  for all to authenticated
  using (
    exists (
      select 1 from public.findings f
      where f.id = reviews.finding_id and public.is_project_owner(f.project_id)
    )
  )
  with check (
    exists (
      select 1 from public.findings f
      where f.id = reviews.finding_id and public.is_project_owner(f.project_id)
    )
  );

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
-- RLS narrows access; these grants let the authenticated role reach the tables
-- at all. Supabase may also grant anon by default, but every policy targets the
-- authenticated role, so signed-out requests still see nothing.

grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on table
  public.workspaces,
  public.projects,
  public.sources,
  public.records,
  public.claims,
  public.evidence,
  public.findings,
  public.finding_records,
  public.reviews,
  public.documents
to authenticated;

-- Ask PostgREST to pick up the new tables immediately.
notify pgrst, 'reload schema';
