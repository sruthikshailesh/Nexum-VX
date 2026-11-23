-- 011_decisions.sql
-- Decisions: rules-based detection, human confirmation, manual log and history.
-- Idempotent. Run in the Supabase SQL editor after 010_documents_versions.sql.
-- Does not change the engine, review functions or AI code.

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

create table if not exists public.decisions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  kind text not null check (kind in ('decided', 'open')),
  status text not null default 'candidate'
    check (status in ('candidate', 'accepted', 'rejected', 'superseded')),
  title text not null,
  summary text,
  rationale text,
  decided_at date,
  owner text,
  strength text check (strength in ('strong', 'weak')),
  origin text not null default 'detected' check (origin in ('detected', 'manual')),
  fingerprint text,
  subject text not null default '',
  evidence_hash text,
  superseded_by uuid references public.decisions(id) on delete set null,
  review_note text,
  reviewed_at timestamptz,
  reviewed_by uuid,
  resolved_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists decisions_project_fingerprint_key
  on public.decisions (project_id, fingerprint)
  where fingerprint is not null;

create index if not exists decisions_project_status_kind_idx
  on public.decisions (project_id, status, kind);

create table if not exists public.decision_records (
  decision_id uuid not null references public.decisions(id) on delete cascade,
  record_id uuid not null references public.records(id) on delete cascade,
  role text not null check (role in ('source', 'implementation', 'related')),
  excerpt text,
  label text,
  position integer not null default 0,
  primary key (decision_id, record_id, role)
);

create index if not exists decision_records_record_idx
  on public.decision_records (record_id);

create table if not exists public.decision_events (
  id uuid primary key default gen_random_uuid(),
  decision_id uuid not null references public.decisions(id) on delete cascade,
  event text not null,
  actor uuid default auth.uid(),
  note text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists decision_events_decision_idx
  on public.decision_events (decision_id, created_at);

create table if not exists public.decision_runs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  created_at timestamptz not null default now(),
  records_scanned integer not null default 0,
  found integer not null default 0,
  created integer not null default 0,
  updated integer not null default 0,
  resolved integer not null default 0,
  triggered_by uuid default auth.uid()
);

create index if not exists decision_runs_project_idx
  on public.decision_runs (project_id, created_at desc);

-- updated_at -----------------------------------------------------------------

create or replace function public.decisions_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists decisions_set_updated_at on public.decisions;
create trigger decisions_set_updated_at
  before update on public.decisions
  for each row
  execute function public.decisions_set_updated_at();

-- decision_events is append-only ----------------------------------------------

create or replace function public.decision_events_append_only()
returns trigger
language plpgsql
as $$
begin
  -- A cascade from a deleted decision or project runs at trigger depth > 1 and
  -- is allowed; a direct edit or delete by a client is always refused.
  if tg_op = 'UPDATE' or pg_trigger_depth() <= 1 then
    raise exception 'invalid_decision: Decision history is append-only.'
      using errcode = 'P0001';
  end if;

  return old;
end;
$$;

drop trigger if exists decision_events_append_only on public.decision_events;
create trigger decision_events_append_only
  before update or delete on public.decision_events
  for each row
  execute function public.decision_events_append_only();

-- ---------------------------------------------------------------------------
-- 2. Row level security
-- ---------------------------------------------------------------------------

alter table public.decisions enable row level security;
alter table public.decision_records enable row level security;
alter table public.decision_events enable row level security;
alter table public.decision_runs enable row level security;

drop policy if exists decisions_owner on public.decisions;
create policy decisions_owner on public.decisions
  for all
  using (public.is_project_owner(project_id))
  with check (public.is_project_owner(project_id));

drop policy if exists decision_records_owner on public.decision_records;
create policy decision_records_owner on public.decision_records
  for all
  using (
    exists (
      select 1 from public.decisions d
      where d.id = decision_records.decision_id
        and public.is_project_owner(d.project_id)
    )
  )
  with check (
    exists (
      select 1 from public.decisions d
      where d.id = decision_records.decision_id
        and public.is_project_owner(d.project_id)
    )
  );

drop policy if exists decision_events_owner on public.decision_events;
create policy decision_events_owner on public.decision_events
  for all
  using (
    exists (
      select 1 from public.decisions d
      where d.id = decision_events.decision_id
        and public.is_project_owner(d.project_id)
    )
  )
  with check (
    exists (
      select 1 from public.decisions d
      where d.id = decision_events.decision_id
        and public.is_project_owner(d.project_id)
    )
  );

drop policy if exists decision_runs_owner on public.decision_runs;
create policy decision_runs_owner on public.decision_runs
  for all
  using (public.is_project_owner(project_id))
  with check (public.is_project_owner(project_id));

-- ---------------------------------------------------------------------------
-- 3. upsert_decision_candidates
-- ---------------------------------------------------------------------------
-- Human-owned fields (title, summary, rationale, decided_at, owner, status) on
-- a reviewed or manual decision are never overwritten. Only its implementation
-- and related links are refreshed.

drop function if exists public.upsert_decision_candidates(uuid, jsonb);

create or replace function public.upsert_decision_candidates(
  p_project_id uuid,
  p_items jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_item jsonb;
  v_decision public.decisions%rowtype;
  v_created integer := 0;
  v_updated integer := 0;
  v_resolved integer := 0;
  v_found integer := 0;
  v_scanned integer := 0;
  v_fingerprints text[] := '{}';
  v_ref text;
  v_record_id uuid;
  v_source jsonb;
  v_position integer;
begin
  if not public.is_project_owner(p_project_id) then
    raise exception 'invalid_decision: You are not allowed to detect decisions in this project.'
      using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtext('decisions:' || p_project_id::text));

  select count(*)::int into v_scanned
  from public.records
  where project_id = p_project_id;

  for v_item in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb))
  loop
    v_found := v_found + 1;
    v_fingerprints := v_fingerprints || (v_item ->> 'fingerprint');

    select * into v_decision
    from public.decisions
    where project_id = p_project_id
      and fingerprint = v_item ->> 'fingerprint'
    for update;

    if not found then
      insert into public.decisions (
        project_id, kind, status, title, summary, decided_at, owner, strength,
        origin, fingerprint, subject, evidence_hash
      ) values (
        p_project_id,
        v_item ->> 'kind',
        'candidate',
        v_item ->> 'title',
        nullif(v_item ->> 'summary', ''),
        (v_item ->> 'decided_at')::date,
        nullif(v_item ->> 'owner', ''),
        v_item ->> 'strength',
        'detected',
        v_item ->> 'fingerprint',
        coalesce(v_item ->> 'subject', ''),
        v_item ->> 'evidence_hash'
      )
      returning * into v_decision;

      insert into public.decision_records (decision_id, record_id, role, excerpt, label, position)
      select v_decision.id, r.id, 'source', s ->> 'excerpt', null,
             coalesce((s ->> 'position')::int, 0)
      from jsonb_array_elements(coalesce(v_item -> 'sources', '[]'::jsonb)) s
      join public.records r
        on r.project_id = p_project_id
       and r.ref_id = s ->> 'ref_id';

      insert into public.decision_records (decision_id, record_id, role, excerpt, label, position)
      select v_decision.id, r.id, 'implementation', null, null, 0
      from jsonb_array_elements_text(coalesce(v_item -> 'implementation', '[]'::jsonb)) i (ref)
      join public.records r
        on r.project_id = p_project_id
       and r.ref_id = i.ref;

      insert into public.decision_events (decision_id, event, data)
      values (v_decision.id, 'detected', jsonb_build_object('fingerprint', v_decision.fingerprint));

      v_created := v_created + 1;

    elsif v_decision.status = 'candidate'
          and v_decision.evidence_hash is distinct from v_item ->> 'evidence_hash' then

      update public.decisions
      set title = v_item ->> 'title',
          summary = nullif(v_item ->> 'summary', ''),
          kind = v_item ->> 'kind',
          strength = v_item ->> 'strength',
          subject = coalesce(v_item ->> 'subject', ''),
          decided_at = (v_item ->> 'decided_at')::date,
          owner = nullif(v_item ->> 'owner', ''),
          evidence_hash = v_item ->> 'evidence_hash',
          resolved_at = null
      where id = v_decision.id
      returning * into v_decision;

      delete from public.decision_records
      where decision_id = v_decision.id
        and role in ('source', 'implementation', 'related');

      insert into public.decision_records (decision_id, record_id, role, excerpt, label, position)
      select v_decision.id, r.id, 'source', s ->> 'excerpt', null,
             coalesce((s ->> 'position')::int, 0)
      from jsonb_array_elements(coalesce(v_item -> 'sources', '[]'::jsonb)) s
      join public.records r
        on r.project_id = p_project_id
       and r.ref_id = s ->> 'ref_id';

      insert into public.decision_records (decision_id, record_id, role, excerpt, label, position)
      select v_decision.id, r.id, 'implementation', null, null, 0
      from jsonb_array_elements_text(coalesce(v_item -> 'implementation', '[]'::jsonb)) i (ref)
      join public.records r
        on r.project_id = p_project_id
       and r.ref_id = i.ref;

      insert into public.decision_events (decision_id, event, data)
      values (v_decision.id, 'updated', jsonb_build_object('fingerprint', v_decision.fingerprint));

      v_updated := v_updated + 1;

    elsif v_decision.status <> 'candidate' then
      -- Reviewed or manual: refresh only implementation evidence.
      delete from public.decision_records
      where decision_id = v_decision.id
        and role = 'implementation';

      insert into public.decision_records (decision_id, record_id, role, excerpt, label, position)
      select v_decision.id, r.id, 'implementation', null, null, 0
      from jsonb_array_elements_text(coalesce(v_item -> 'implementation', '[]'::jsonb)) i (ref)
      join public.records r
        on r.project_id = p_project_id
       and r.ref_id = i.ref;

      update public.decisions
      set evidence_hash = v_item ->> 'evidence_hash'
      where id = v_decision.id;

      v_updated := v_updated + 1;
    end if;
  end loop;

  -- Detected candidates that no longer appear are stale. Reviewed and manual
  -- decisions are never auto-resolved.
  with stale as (
    update public.decisions
    set resolved_at = now()
    where project_id = p_project_id
      and origin = 'detected'
      and status = 'candidate'
      and resolved_at is null
      and fingerprint is not null
      and not (fingerprint = any (v_fingerprints))
    returning id
  )
  select count(*)::int into v_resolved from stale;

  insert into public.decision_runs (
    project_id, records_scanned, found, created, updated, resolved
  ) values (
    p_project_id, v_scanned, v_found, v_created, v_updated, v_resolved
  );

  return jsonb_build_object(
    'found', v_found,
    'created', v_created,
    'updated', v_updated,
    'resolved', v_resolved,
    'records_scanned', v_scanned,
    'last_detected_at', now()
  );
end;
$$;

revoke all on function public.upsert_decision_candidates(uuid, jsonb) from public;
grant execute on function public.upsert_decision_candidates(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. review_decision
-- ---------------------------------------------------------------------------

drop function if exists public.review_decision(uuid, text, text, text, text, text, date, text, uuid);

create or replace function public.review_decision(
  p_decision_id uuid,
  p_action text,
  p_note text default null,
  p_title text default null,
  p_summary text default null,
  p_rationale text default null,
  p_decided_at date default null,
  p_owner text default null,
  p_superseded_by uuid default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_decision public.decisions%rowtype;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_title text := nullif(btrim(coalesce(p_title, '')), '');
  v_summary text := nullif(p_summary, '');
  v_rationale text := nullif(p_rationale, '');
  v_changed jsonb := '{}'::jsonb;
  v_target public.decisions%rowtype;
begin
  select * into v_decision
  from public.decisions
  where id = p_decision_id
  for update;

  if not found then
    raise exception 'invalid_decision: This decision no longer exists.'
      using errcode = 'P0001';
  end if;

  if not public.is_project_owner(v_decision.project_id) then
    raise exception 'invalid_decision: You are not allowed to review decisions in this project.'
      using errcode = 'P0001';
  end if;

  if p_action = 'accept' then
    if v_decision.status <> 'candidate' then
      raise exception 'invalid_transition: Only candidates can be accepted.'
        using errcode = 'P0001';
    end if;

    update public.decisions
    set status = 'accepted', reviewed_at = now(), reviewed_by = auth.uid(),
        review_note = v_note
    where id = v_decision.id
    returning * into v_decision;

    v_changed := jsonb_build_object('status', 'accepted');

  elsif p_action = 'reject' then
    if v_decision.status not in ('candidate', 'accepted') then
      raise exception 'invalid_transition: Only candidates or accepted decisions can be rejected.'
        using errcode = 'P0001';
    end if;

    if v_note is null then
      raise exception 'invalid_decision: A rejection needs a note.'
        using errcode = 'P0001';
    end if;

    update public.decisions
    set status = 'rejected', superseded_by = null, reviewed_at = now(),
        reviewed_by = auth.uid(), review_note = v_note
    where id = v_decision.id
    returning * into v_decision;

    v_changed := jsonb_build_object('status', 'rejected');

  elsif p_action = 'restore' then
    if v_decision.status <> 'rejected' then
      raise exception 'invalid_transition: Only rejected decisions can be restored.'
        using errcode = 'P0001';
    end if;

    update public.decisions
    set status = 'candidate', reviewed_at = now(), reviewed_by = auth.uid(),
        review_note = v_note
    where id = v_decision.id
    returning * into v_decision;

    v_changed := jsonb_build_object('status', 'candidate');

  elsif p_action = 'supersede' then
    if v_decision.status <> 'accepted' then
      raise exception 'invalid_transition: Only accepted decisions can be superseded.'
        using errcode = 'P0001';
    end if;

    if p_superseded_by is null then
      raise exception 'invalid_decision: Choose the decision that replaces this one.'
        using errcode = 'P0001';
    end if;

    select * into v_target
    from public.decisions
    where id = p_superseded_by
    for update;

    if not found then
      raise exception 'invalid_decision: The replacement decision was not found.'
        using errcode = 'P0001';
    end if;

    if v_target.project_id <> v_decision.project_id then
      raise exception 'invalid_decision: The replacement decision belongs to another project.'
        using errcode = 'P0001';
    end if;

    if v_target.id = v_decision.id then
      raise exception 'invalid_decision: A decision cannot supersede itself.'
        using errcode = 'P0001';
    end if;

    if v_target.status <> 'accepted' then
      raise exception 'invalid_decision: Only an accepted decision can replace another.'
        using errcode = 'P0001';
    end if;

    update public.decisions
    set status = 'superseded', superseded_by = v_target.id,
        reviewed_at = now(), reviewed_by = auth.uid(), review_note = v_note
    where id = v_decision.id
    returning * into v_decision;

    v_changed := jsonb_build_object('status', 'superseded', 'superseded_by', v_target.id);

  elsif p_action = 'unsupersede' then
    if v_decision.status <> 'superseded' then
      raise exception 'invalid_transition: Only superseded decisions can be restored this way.'
        using errcode = 'P0001';
    end if;

    update public.decisions
    set status = 'accepted', superseded_by = null,
        reviewed_at = now(), reviewed_by = auth.uid(), review_note = v_note
    where id = v_decision.id
    returning * into v_decision;

    v_changed := jsonb_build_object('status', 'accepted');

  elsif p_action = 'edit' then
    if v_decision.status not in ('candidate', 'accepted') then
      raise exception 'invalid_transition: Only candidates or accepted decisions can be edited.'
        using errcode = 'P0001';
    end if;

    if v_title is not null and char_length(v_title) > 200 then
      raise exception 'invalid_decision: A title must be 200 characters or fewer.'
        using errcode = 'P0001';
    end if;

    if v_summary is not null and char_length(v_summary) > 1000 then
      raise exception 'invalid_decision: A summary must be 1000 characters or fewer.'
        using errcode = 'P0001';
    end if;

    if v_rationale is not null and char_length(v_rationale) > 1000 then
      raise exception 'invalid_decision: A rationale must be 1000 characters or fewer.'
        using errcode = 'P0001';
    end if;

    update public.decisions
    set title = coalesce(v_title, title),
        summary = coalesce(v_summary, summary),
        rationale = coalesce(v_rationale, rationale),
        decided_at = coalesce(p_decided_at, decided_at),
        owner = coalesce(nullif(btrim(coalesce(p_owner, '')), ''), owner),
        reviewed_at = now(),
        reviewed_by = auth.uid()
    where id = v_decision.id
    returning * into v_decision;

    v_changed := jsonb_strip_nulls(jsonb_build_object(
      'title', v_title,
      'summary', v_summary,
      'rationale', v_rationale,
      'decided_at', p_decided_at,
      'owner', nullif(btrim(coalesce(p_owner, '')), '')
    ));

  else
    raise exception 'invalid_decision: Unknown action %.', p_action
      using errcode = 'P0001';
  end if;

  insert into public.decision_events (decision_id, event, note, data)
  values (v_decision.id, p_action, v_note, v_changed);

  return jsonb_build_object(
    'decision_id', v_decision.id,
    'status', v_decision.status,
    'reviewed_at', v_decision.reviewed_at,
    'reviewed_by', v_decision.reviewed_by,
    'superseded_by', v_decision.superseded_by
  );
end;
$$;

revoke all on function public.review_decision(uuid, text, text, text, text, text, date, text, uuid) from public;
grant execute on function public.review_decision(uuid, text, text, text, text, text, date, text, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. create_manual_decision
-- ---------------------------------------------------------------------------

drop function if exists public.create_manual_decision(uuid, text, text, text, text, date, text, text[]);

create or replace function public.create_manual_decision(
  p_project_id uuid,
  p_kind text,
  p_title text,
  p_summary text,
  p_rationale text,
  p_decided_at date,
  p_owner text,
  p_refs text[]
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_decision public.decisions%rowtype;
  v_title text := btrim(coalesce(p_title, ''));
  v_summary text := nullif(btrim(coalesce(p_summary, '')), '');
  v_rationale text := nullif(btrim(coalesce(p_rationale, '')), '');
  v_refs text[] := coalesce(p_refs, '{}'::text[]);
  v_unknown text[];
  v_position integer := 0;
begin
  if not public.is_project_owner(p_project_id) then
    raise exception 'invalid_decision: You are not allowed to log decisions in this project.'
      using errcode = 'P0001';
  end if;

  if p_kind not in ('decided', 'open') then
    raise exception 'invalid_decision: A decision is either decided or open.'
      using errcode = 'P0001';
  end if;

  if char_length(v_title) = 0 then
    raise exception 'invalid_decision: A decision needs a title.'
      using errcode = 'P0001';
  end if;

  if char_length(v_title) > 200 then
    raise exception 'invalid_decision: A title must be 200 characters or fewer.'
      using errcode = 'P0001';
  end if;

  if v_summary is not null and char_length(v_summary) > 1000 then
    raise exception 'invalid_decision: A summary must be 1000 characters or fewer.'
      using errcode = 'P0001';
  end if;

  if v_rationale is not null and char_length(v_rationale) > 1000 then
    raise exception 'invalid_decision: A rationale must be 1000 characters or fewer.'
      using errcode = 'P0001';
  end if;

  select array_agg(ref) into v_unknown
  from unnest(v_refs) as ref
  where not exists (
    select 1 from public.records r
    where r.project_id = p_project_id and r.ref_id = ref
  );

  if v_unknown is not null then
    raise exception 'invalid_decision: Unknown record refs: %', array_to_string(v_unknown, ', ')
      using errcode = 'P0001';
  end if;

  insert into public.decisions (
    project_id, kind, status, title, summary, rationale, decided_at, owner,
    origin, fingerprint, subject, created_by
  ) values (
    p_project_id, p_kind, 'accepted', v_title, v_summary, v_rationale,
    p_decided_at, nullif(btrim(coalesce(p_owner, '')), ''), 'manual', null, '',
    auth.uid()
  )
  returning * into v_decision;

  insert into public.decision_records (decision_id, record_id, role, position)
  select v_decision.id, r.id, 'source', row_number() over (order by r.ref_id) - 1
  from public.records r
  where r.project_id = p_project_id
    and r.ref_id = any (v_refs);

  insert into public.decision_events (decision_id, event, data)
  values (v_decision.id, 'created', jsonb_build_object('origin', 'manual'));

  return jsonb_build_object(
    'decision_id', v_decision.id,
    'status', v_decision.status,
    'title', v_decision.title
  );
end;
$$;

revoke all on function public.create_manual_decision(uuid, text, text, text, text, date, text, text[]) from public;
grant execute on function public.create_manual_decision(uuid, text, text, text, text, date, text, text[]) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Read models
-- ---------------------------------------------------------------------------

create or replace view public.v_accepted_decisions
with (security_invoker = true) as
select
  d.id,
  d.project_id,
  d.kind,
  d.status,
  d.title,
  d.summary,
  d.rationale,
  d.decided_at,
  d.owner,
  d.strength,
  d.origin,
  d.subject,
  d.evidence_hash,
  d.superseded_by,
  s.title as superseded_by_title,
  d.reviewed_at,
  d.created_at,
  d.updated_at,
  coalesce(
    (
      select jsonb_agg(
        jsonb_build_object(
          'record_id', dr.record_id,
          'role', dr.role,
          'excerpt', dr.excerpt,
          'label', dr.label,
          'position', dr.position,
          'ref_id', r.ref_id,
          'type', r.type,
          'title', r.title,
          'body', r.body,
          'status', r.status,
          'owner', r.owner,
          'occurred_at', r.occurred_at
        )
        order by dr.role, dr.position, r.ref_id
      )
      from public.decision_records dr
      join public.records r on r.id = dr.record_id
      where dr.decision_id = d.id
    ),
    '[]'::jsonb
  ) as records
from public.decisions d
left join public.decisions s on s.id = d.superseded_by
where d.status in ('accepted', 'superseded')
  and d.resolved_at is null;

drop function if exists public.decision_counts(uuid);

create or replace function public.decision_counts(p_project_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_result jsonb;
begin
  if not public.is_project_owner(p_project_id) then
    raise exception 'invalid_decision: You are not allowed to read decisions in this project.'
      using errcode = 'P0001';
  end if;

  select jsonb_build_object(
    'candidates', count(*) filter (where status = 'candidate' and resolved_at is null),
    'accepted', count(*) filter (where status = 'accepted' and resolved_at is null),
    'open_accepted', count(*) filter (
      where status = 'accepted' and kind = 'open' and resolved_at is null
    ),
    'open_candidates', count(*) filter (
      where status = 'candidate' and kind = 'open' and resolved_at is null
    ),
    'rejected', count(*) filter (where status = 'rejected' and resolved_at is null),
    'superseded', count(*) filter (where status = 'superseded' and resolved_at is null),
    'code_recorded', count(*) filter (
      where status = 'accepted'
        and resolved_at is null
        and exists (
          select 1 from public.decision_records dr
          where dr.decision_id = decisions.id and dr.role = 'implementation'
        )
    ),
    'last_detected_at', (
      select max(created_at) from public.decision_runs where project_id = p_project_id
    )
  )
  into v_result
  from public.decisions
  where project_id = p_project_id;

  return v_result;
end;
$$;

revoke all on function public.decision_counts(uuid) from public;
grant execute on function public.decision_counts(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Grants and schema reload
-- ---------------------------------------------------------------------------

grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------------
-- SQL to run: just this file (supabase/migrations/011_decisions.sql).
-- ---------------------------------------------------------------------------
