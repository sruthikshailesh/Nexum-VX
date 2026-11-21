import { fail } from '@/lib/api/client'
import { DEMO_PROJECT, DEMO_SOURCE_NAME, SHOPSPHERE_RECORDS } from '@/lib/demo/shopsphere'
import { requireSupabase } from '@/lib/supabase'
import type { RecordInsert } from '@/types/database'

export interface LoadDemoResult {
  projectId: string
  /** Records inserted by this call. */
  created: number
  /** Records updated by this call. */
  updated: number
}

interface DemoProject {
  id: string
}

async function findDemoProject(workspaceId: string): Promise<DemoProject | null> {
  const { data, error } = await requireSupabase()
    .from('projects')
    .select('id')
    .eq('workspace_id', workspaceId)
    .eq('name', DEMO_PROJECT.name)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()

  if (error) {
    fail(error)
  }

  return data
}

async function ensureDemoProject(workspaceId: string): Promise<string> {
  const existing = await findDemoProject(workspaceId)

  if (existing) {
    return existing.id
  }

  const { data, error } = await requireSupabase()
    .from('projects')
    .insert({
      workspace_id: workspaceId,
      name: DEMO_PROJECT.name,
      description: DEMO_PROJECT.description,
    })
    .select('id')
    .single()

  if (error) {
    fail(error)
  }

  return data.id
}

async function ensureDemoSource(projectId: string): Promise<string> {
  const client = requireSupabase()

  const { data: existing, error } = await client
    .from('sources')
    .select('id')
    .eq('project_id', projectId)
    .eq('name', DEMO_SOURCE_NAME)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()

  if (error) {
    fail(error)
  }

  if (existing) {
    return existing.id
  }

  const { data, error: insertError } = await client
    .from('sources')
    .insert({ project_id: projectId, kind: 'upload', name: DEMO_SOURCE_NAME, status: 'ready' })
    .select('id')
    .single()

  if (insertError) {
    fail(insertError)
  }

  return data.id
}

/**
 * sources.record_count is optional in the schema. Probe once and update only
 * when the column is actually queryable; never fail the demo load over it.
 */
let recordCountColumn: boolean | null = null

async function syncSourceRecordCount(sourceId: string, count: number): Promise<void> {
  const client = requireSupabase()

  if (recordCountColumn === null) {
    const { error } = await client.from('sources').select('record_count').limit(1)
    recordCountColumn = error === null
  }

  if (!recordCountColumn) {
    return
  }

  await client.from('sources').update({ record_count: count }).eq('id', sourceId)
}

async function createOrUpdateDemo(workspaceId: string): Promise<LoadDemoResult> {
  const client = requireSupabase()
  const projectId = await ensureDemoProject(workspaceId)
  const sourceId = await ensureDemoSource(projectId)

  const { data: existingRows, error: existingError } = await client
    .from('records')
    .select('ref_id')
    .eq('project_id', projectId)

  if (existingError) {
    fail(existingError)
  }

  const existingRefs = new Set(
    existingRows.map((row) => row.ref_id).filter((ref): ref is string => typeof ref === 'string'),
  )

  const created = SHOPSPHERE_RECORDS.filter((record) => !existingRefs.has(record.ref_id)).length
  const updated = SHOPSPHERE_RECORDS.length - created

  const rows: RecordInsert[] = SHOPSPHERE_RECORDS.map((record) => ({
    project_id: projectId,
    source_id: sourceId,
    ref_id: record.ref_id,
    type: record.type,
    title: record.title,
    body: record.body,
    status: record.status,
    owner: record.owner,
    occurred_at: record.occurred_at,
    metadata: {
      related: record.metadata.related,
      blocked_by: record.metadata.blocked_by,
    },
  }))

  const { error: upsertError } = await client
    .from('records')
    .upsert(rows, { onConflict: 'project_id,ref_id' })

  if (upsertError) {
    fail(upsertError)
  }

  await syncSourceRecordCount(sourceId, SHOPSPHERE_RECORDS.length)

  return { projectId, created, updated }
}

let inflight: Promise<LoadDemoResult> | null = null

/** Loads the ShopSphere demo into the workspace. Safe to call repeatedly. */
export function loadDemo(workspaceId: string): Promise<LoadDemoResult> {
  if (!inflight) {
    inflight = createOrUpdateDemo(workspaceId).finally(() => {
      inflight = null
    })
  }

  return inflight
}

/**
 * Removes only the demo source and the records that belong to it. Records from
 * any other source, and the project itself, are left untouched.
 */
export async function resetDemo(projectId: string): Promise<{ deleted: number }> {
  const client = requireSupabase()

  const { data: sources, error } = await client
    .from('sources')
    .select('id')
    .eq('project_id', projectId)
    .eq('name', DEMO_SOURCE_NAME)

  if (error) {
    fail(error)
  }

  if (sources.length === 0) {
    return { deleted: 0 }
  }

  const sourceIds = sources.map((source) => source.id)

  const { count: recordCount, error: countError } = await client
    .from('records')
    .select('*', { count: 'exact', head: true })
    .eq('project_id', projectId)
    .in('source_id', sourceIds)

  if (countError) {
    fail(countError)
  }

  const { error: deleteRecordsError } = await client
    .from('records')
    .delete()
    .eq('project_id', projectId)
    .in('source_id', sourceIds)

  if (deleteRecordsError) {
    fail(deleteRecordsError)
  }

  const { error: deleteSourcesError } = await client.from('sources').delete().in('id', sourceIds)

  if (deleteSourcesError) {
    fail(deleteSourcesError)
  }

  return { deleted: recordCount ?? 0 }
}
