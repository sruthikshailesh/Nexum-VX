import { fail } from '@/lib/api/client'
import { invalidateCache, PROJECT_CACHE_PREFIX } from '@/lib/api/cache'
import { DEMO_PROJECT, DEMO_SOURCE_NAME } from '@/lib/demo/shopsphere'
import { SHOPSPHERE_SEED } from '@/data/shopsphereSeed'
import { toRecordInsert } from '@/lib/demo/mapSeed'
import { normaliseRef } from '@/lib/refs'
import { requireSupabase } from '@/lib/supabase'
import { ensureWorkspace } from '@/lib/api/workspaces'
import type { SourceInsert } from '@/types/database'

export interface LoadDemoResult {
  projectId: string
  /** Records inserted by this call. */
  created: number
  /** Records updated by this call. */
  updated: number
  /** Total records in the project after this call. */
  count: number
}

export interface DiagnoseStep {
  name: string
  status: 'pass' | 'fail'
  detail?: string
  error?: string
}

export interface DiagnoseResult {
  ok: boolean
  steps: DiagnoseStep[]
}

interface DemoProject {
  id: string
}

const columnCache = new Map<string, boolean>()

async function hasColumn(table: string, column: string): Promise<boolean> {
  const key = `${table}.${column}`
  const cached = columnCache.get(key)
  if (cached !== undefined) {
    return cached
  }

  interface ColumnProbeClient {
    from: (table: string) => {
      select: (column: string) => { limit: (n: number) => Promise<{ error: { code?: string } | null }> }
    }
  }
  const { error } = await (requireSupabase() as unknown as ColumnProbeClient)
    .from(table)
    .select(column)
    .limit(1)
  // PostgREST reports a missing column as 42703 / PGRST204.
  const exists = !error || (error.code !== '42703' && error.code !== 'PGRST204')
  columnCache.set(key, exists)
  return exists
}

function logError(context: string, error: unknown): void {
  console.error(`[demo] ${context}`, error)
}

function errorText(error: unknown): string {
  if (error && typeof error === 'object') {
    const e = error as { message?: string; details?: string; hint?: string; code?: string }
    const parts = [e.message, e.details, e.hint, e.code].filter(
      (part): part is string => typeof part === 'string' && part.length > 0,
    )
    if (parts.length > 0) {
      return parts.join(' | ')
    }
  }
  if (error instanceof Error && error.message) {
    return error.message
  }
  return String(error)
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
    logError('findDemoProject', error)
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
    logError('ensureDemoProject', error)
    fail(error)
  }

  if (!data?.id) {
    const err = new Error('Project insert did not return an id')
    logError('ensureDemoProject', err)
    throw err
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
    logError('ensureDemoSource (select)', error)
    fail(error)
  }

  if (existing) {
    return existing.id
  }

  const insertPayload: Record<string, unknown> = {
    project_id: projectId,
    kind: 'upload',
    name: DEMO_SOURCE_NAME,
    status: 'ready',
  }

  if (await hasColumn('sources', 'filename')) {
    insertPayload.filename = DEMO_SOURCE_NAME
  }
  if (await hasColumn('sources', 'format')) {
    insertPayload.format = 'demo'
  }
  if (await hasColumn('sources', 'file_name')) {
    insertPayload.file_name = DEMO_SOURCE_NAME
  }

  const { data, error: insertError } = await client
    .from('sources')
    .insert(insertPayload as unknown as SourceInsert)
    .select('id')
    .single()

  if (insertError) {
    logError('ensureDemoSource (insert)', insertError)
    fail(insertError)
  }

  if (!data?.id) {
    const err = new Error('Source insert did not return an id')
    logError('ensureDemoSource', err)
    throw err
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

  const { error } = await client.from('sources').update({ record_count: count }).eq('id', sourceId)
  if (error) {
    logError('syncSourceRecordCount', error)
  }
}

async function upsertDemoRecords(projectId: string, sourceId: string): Promise<{ created: number; updated: number }> {
  const client = requireSupabase()

  const { data: existingRows, error: existingError } = await client
    .from('records')
    .select('ref_id')
    .eq('project_id', projectId)

  if (existingError) {
    logError('upsertDemoRecords (select existing)', existingError)
    fail(existingError)
  }

  const existingRefs = new Set(
    (existingRows ?? [])
      .map((row) => row.ref_id)
      .filter((ref): ref is string => typeof ref === 'string'),
  )

  const seedRefs = SHOPSPHERE_SEED.map((record) => normaliseRef(record.ref_id))

  const created = SHOPSPHERE_SEED.filter((record) => !existingRefs.has(normaliseRef(record.ref_id))).length
  const updated = SHOPSPHERE_SEED.length - created

  const rows = SHOPSPHERE_SEED.map((record) =>
    toRecordInsert(record, projectId, sourceId),
  )

  const { error: upsertError } = await client
    .from('records')
    .upsert(rows, { onConflict: 'project_id,ref_id' })

  if (upsertError) {
    logError('upsertDemoRecords (upsert)', upsertError)
    fail(upsertError)
  }

  // Remove leftovers from the old 23-record demo dataset.
  const { error: deleteLeftoversError } = await client
    .from('records')
    .delete()
    .eq('source_id', sourceId)
    .not('ref_id', 'in', `(${seedRefs.map((ref) => `"${ref}"`).join(',')})`)

  if (deleteLeftoversError) {
    logError('upsertDemoRecords (delete leftovers)', deleteLeftoversError)
    fail(deleteLeftoversError)
  }

  const { count, error: countError } = await client
    .from('records')
    .select('*', { count: 'exact', head: true })
    .eq('project_id', projectId)

  if (countError) {
    logError('upsertDemoRecords (count)', countError)
    fail(countError)
  }

  const total = count ?? 0
  if (total !== SHOPSPHERE_SEED.length) {
    const err = new Error(
      `Demo load incomplete: expected ${SHOPSPHERE_SEED.length} records but found ${total}`,
    )
    logError('upsertDemoRecords', err)
    throw err
  }

  await syncSourceRecordCount(sourceId, SHOPSPHERE_SEED.length)

  return { created, updated }
}

async function createOrUpdateDemo(workspaceId: string): Promise<LoadDemoResult> {
  const projectId = await ensureDemoProject(workspaceId)
  const sourceId = await ensureDemoSource(projectId)
  const { created, updated } = await upsertDemoRecords(projectId, sourceId)

  const { count, error: countError } = await requireSupabase()
    .from('records')
    .select('*', { count: 'exact', head: true })
    .eq('project_id', projectId)

  if (countError) {
    logError('createOrUpdateDemo (count)', countError)
    fail(countError)
  }

  invalidateCache(PROJECT_CACHE_PREFIX)

  return { projectId, created, updated, count: count ?? 0 }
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
    logError('resetDemo (select sources)', error)
    fail(error)
  }

  if (!sources || sources.length === 0) {
    return { deleted: 0 }
  }

  const sourceIds = sources.map((source) => source.id)

  const { count: recordCount, error: countError } = await client
    .from('records')
    .select('*', { count: 'exact', head: true })
    .eq('project_id', projectId)
    .in('source_id', sourceIds)

  if (countError) {
    logError('resetDemo (count)', countError)
    fail(countError)
  }

  const { error: deleteRecordsError } = await client
    .from('records')
    .delete()
    .eq('project_id', projectId)
    .in('source_id', sourceIds)

  if (deleteRecordsError) {
    logError('resetDemo (delete records)', deleteRecordsError)
    fail(deleteRecordsError)
  }

  const { error: deleteSourcesError } = await client.from('sources').delete().in('id', sourceIds)

  if (deleteSourcesError) {
    logError('resetDemo (delete sources)', deleteSourcesError)
    fail(deleteSourcesError)
  }

  invalidateCache(PROJECT_CACHE_PREFIX)

  return { deleted: recordCount ?? 0 }
}

export async function diagnoseDemo(): Promise<DiagnoseResult> {
  const steps: DiagnoseStep[] = []

  // 1. Auth session exists.
  try {
    const { data, error } = await requireSupabase().auth.getSession()
    if (error) {
      logError('diagnose (auth)', error)
      throw error
    }
    const userId = data.session?.user?.id
    if (!userId) {
      throw new Error('No active session')
    }
    steps.push({ name: 'Auth session exists', status: 'pass', detail: userId })
  } catch (error) {
    steps.push({ name: 'Auth session exists', status: 'fail', error: errorText(error) })
    return { ok: false, steps }
  }

  // 2. Workspace exists (create if missing).
  let workspaceId: string
  try {
    const workspace = await ensureWorkspace()
    workspaceId = workspace.id
    steps.push({ name: 'Workspace exists', status: 'pass', detail: workspaceId })
  } catch (error) {
    logError('diagnose (workspace)', error)
    steps.push({ name: 'Workspace exists', status: 'fail', error: errorText(error) })
    return { ok: false, steps }
  }

  // 3. Project insert returns an id.
  let projectId: string
  try {
    projectId = await ensureDemoProject(workspaceId)
    steps.push({ name: 'Project insert returns an id', status: 'pass', detail: projectId })
  } catch (error) {
    logError('diagnose (project)', error)
    steps.push({ name: 'Project insert returns an id', status: 'fail', error: errorText(error) })
    return { ok: false, steps }
  }

  // 4. Source insert.
  let sourceId: string
  try {
    sourceId = await ensureDemoSource(projectId)
    steps.push({ name: 'Source insert', status: 'pass', detail: sourceId })
  } catch (error) {
    logError('diagnose (source)', error)
    steps.push({ name: 'Source insert', status: 'fail', error: errorText(error) })
    return { ok: false, steps }
  }

  // 5. Records upsert.
  try {
    await upsertDemoRecords(projectId, sourceId)
    steps.push({ name: 'Records upsert', status: 'pass' })
  } catch (error) {
    logError('diagnose (upsert)', error)
    steps.push({ name: 'Records upsert', status: 'fail', error: errorText(error) })
    return { ok: false, steps }
  }

  // 6. Count of records afterwards.
  try {
    const { count, error } = await requireSupabase()
      .from('records')
      .select('*', { count: 'exact', head: true })
      .eq('project_id', projectId)
    if (error) {
      logError('diagnose (count)', error)
      throw error
    }
    const total = count ?? 0
    const ok = total === SHOPSPHERE_SEED.length
    steps.push({
      name: 'Record count after load',
      status: ok ? 'pass' : 'fail',
      detail: `${total} (expected ${SHOPSPHERE_SEED.length})`,
    })
    if (!ok) {
      return { ok: false, steps }
    }
  } catch (error) {
    steps.push({ name: 'Record count after load', status: 'fail', error: errorText(error) })
    return { ok: false, steps }
  }

  return { ok: true, steps }
}
