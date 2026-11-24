import { fail } from '@/lib/api/client'
import { buildRecordSearchFilter } from '@/lib/api/search'
import { normaliseRef } from '@/lib/refs'
import { requireSupabase } from '@/lib/supabase'
import type { Json, RecordRow, RecordType } from '@/types/database'
import type { RecordDetail, RecordListItem } from '@/types/records'

const LIST_COLUMNS = 'id, ref_id, type, title, status, owner, occurred_at, source_id'

export const DEFAULT_RECORD_PAGE_SIZE = 50

export type RecordSort = 'date_desc' | 'date_asc' | 'ref_id' | 'type'

export interface RecordFilters {
  search?: string
  types?: RecordType[]
  sourceId?: string | null
  sort?: RecordSort
  page?: number
  pageSize?: number
}

export interface RecordPage {
  items: RecordListItem[]
  total: number
  page: number
  pageSize: number
}

export interface RecordQueryPlan {
  /** PostgREST `or` filter for the search, or null when not searching. */
  or: string | null
  types: RecordType[]
  sourceId: string | null
  order: {
    column: 'occurred_at' | 'ref_id' | 'type'
    ascending: boolean
    nullsFirst: boolean
  }
  range: { from: number; to: number }
  page: number
  pageSize: number
}

/**
 * Turns UI filters into an explicit server query plan: search condition, type
 * and source filters, ordering and the range for the current page.
 *
 * The search value is quoted and escaped by buildRecordSearchFilter, so commas,
 * quotes and parentheses inside the term stay part of the pattern instead of
 * splitting the PostgREST `or` expression.
 */
export function buildRecordQueryPlan(filters: RecordFilters = {}): RecordQueryPlan {
  const pageSize = Math.max(1, Math.floor(filters.pageSize ?? DEFAULT_RECORD_PAGE_SIZE))
  const page = Math.max(0, Math.floor(filters.page ?? 0))
  const search = filters.search?.trim() ?? ''
  const sort = filters.sort ?? 'date_desc'

  const order: RecordQueryPlan['order'] =
    sort === 'date_asc'
      ? { column: 'occurred_at', ascending: true, nullsFirst: false }
      : sort === 'ref_id'
        ? { column: 'ref_id', ascending: true, nullsFirst: false }
        : sort === 'type'
          ? { column: 'type', ascending: true, nullsFirst: false }
          : { column: 'occurred_at', ascending: false, nullsFirst: false }

  return {
    or: search.length > 0 ? buildRecordSearchFilter(search) : null,
    types: filters.types ?? [],
    sourceId: filters.sourceId ?? null,
    order,
    range: { from: page * pageSize, to: page * pageSize + pageSize - 1 },
    page,
    pageSize,
  }
}

export interface MapRecord {
  ref_id: string
  type: RecordType
  title: string
  body: string | null
  metadata: Json
  owner: string | null
}

export async function listMapRecords(projectId: string): Promise<MapRecord[]> {
  const { data, error } = await requireSupabase()
    .from('records')
    .select('ref_id, type, title, body, metadata, owner')
    .eq('project_id', projectId)

  if (error) {
    fail(error)
  }

  return (data ?? [])
    .filter((row) => Boolean(row.ref_id))
    .map((row) => ({
      ref_id: row.ref_id as string,
      type: row.type as RecordType,
      title: row.title,
      body: row.body,
      metadata: row.metadata ?? null,
      owner: row.owner,
    }))
}

export async function countRecords(projectId: string): Promise<number> {
  const { count, error } = await requireSupabase()
    .from('records')
    .select('*', { count: 'exact', head: true })
    .eq('project_id', projectId)

  if (error) {
    fail(error)
  }

  return count ?? 0
}

/** Ref IDs already present in a project, used to preview created vs updated.
 * Seldom changes and is small: one query, no pagination.
 */
export async function listProjectRefIds(projectId: string): Promise<Set<string>> {
  const { data, error } = await requireSupabase()
    .from('records')
    .select('ref_id')
    .eq('project_id', projectId)

  if (error) {
    fail(error)
  }

  const refs = new Set<string>()

  for (const row of data ?? []) {
    if (row.ref_id) {
      refs.add(normaliseRef(row.ref_id))
    }
  }

  return refs
}

function toListItem(
  row: Pick<
    RecordRow,
    'id' | 'ref_id' | 'type' | 'title' | 'status' | 'owner' | 'occurred_at' | 'source_id'
  >,
): RecordListItem | null {
  if (!row.ref_id) {
    return null
  }

  return {
    id: row.id,
    refId: row.ref_id,
    type: row.type,
    title: row.title,
    status: row.status,
    owner: row.owner,
    occurredAt: row.occurred_at,
    sourceId: row.source_id,
  }
}

/**
 * One page of project records with a server-side count. Filters, sorting and the
 * range are all applied by PostgREST, never in memory.
 */
export async function listRecords(
  projectId: string,
  filters: RecordFilters = {},
): Promise<RecordPage> {
  const plan = buildRecordQueryPlan(filters)

  let query = requireSupabase()
    .from('records')
    .select(LIST_COLUMNS, { count: 'exact' })
    .eq('project_id', projectId)

  if (plan.or) {
    query = query.or(plan.or)
  }

  if (plan.types.length > 0) {
    query = query.in('type', plan.types)
  }

  if (plan.sourceId) {
    query = query.eq('source_id', plan.sourceId)
  }

  const { data, error, count } = await query
    .order(plan.order.column, { ascending: plan.order.ascending, nullsFirst: plan.order.nullsFirst })
    .range(plan.range.from, plan.range.to)

  if (error) {
    fail(error)
  }

  const items = (data ?? [])
    .map((row) => toListItem(row))
    .filter((row): row is RecordListItem => row !== null)

  return {
    items,
    total: count ?? items.length,
    page: plan.page,
    pageSize: plan.pageSize,
  }
}

function readRefList(metadata: Json, key: string): string[] {
  if (metadata === null || typeof metadata !== 'object' || Array.isArray(metadata)) {
    return []
  }

  const value = metadata[key]

  if (!Array.isArray(value)) {
    return []
  }

  return value
    .filter((item): item is string => typeof item === 'string')
    .map((ref) => normaliseRef(ref))
}

/** One record with its body, related refs and source name, or null if absent. */
export async function getRecordByRef(
  projectId: string,
  refId: string,
): Promise<RecordDetail | null> {
  const client = requireSupabase()
  const normalised = normaliseRef(refId)

  const { data, error } = await client
    .from('records')
    .select('id, ref_id, type, title, body, status, owner, occurred_at, metadata, source_id')
    .eq('project_id', projectId)
    .eq('ref_id', normalised)
    .maybeSingle()

  if (error) {
    fail(error)
  }

  if (!data) {
    return null
  }

  let sourceName: string | null = null

  if (data.source_id) {
    const { data: source, error: sourceError } = await client
      .from('sources')
      .select('name')
      .eq('id', data.source_id)
      .maybeSingle()

    if (sourceError) {
      fail(sourceError)
    }

    sourceName = source?.name ?? null
  }

  const related = [
    ...new Set([
      ...readRefList(data.metadata, 'related'),
      ...readRefList(data.metadata, 'blocked_by'),
    ]),
  ].filter((ref) => ref !== normalised)

  return {
    refId: data.ref_id ?? normalised,
    type: data.type,
    title: data.title,
    body: data.body,
    status: data.status,
    owner: data.owner,
    occurredAt: data.occurred_at,
    related,
    metadata: data.metadata ?? null,
    sourceName,
  }
}
