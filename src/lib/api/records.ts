import { fail } from '@/lib/api/client'
import { normaliseRef } from '@/lib/refs'
import { requireSupabase } from '@/lib/supabase'
import type { Json, RecordRow } from '@/types/database'
import type { RecordDetail, RecordListItem } from '@/types/records'

const LIST_COLUMNS = 'id, ref_id, type, title, status, owner, occurred_at, source_id'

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

/** Project records, most recent first. Records without a ref ID are skipped. */
export async function listRecords(projectId: string): Promise<RecordListItem[]> {
  const { data, error } = await requireSupabase()
    .from('records')
    .select(LIST_COLUMNS)
    .eq('project_id', projectId)
    .order('occurred_at', { ascending: false, nullsFirst: false })

  if (error) {
    fail(error)
  }

  return data.map((row) => toListItem(row)).filter((row): row is RecordListItem => row !== null)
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
