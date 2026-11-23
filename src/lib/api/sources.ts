import { fail } from '@/lib/api/client'
import { invalidateCache, PROJECT_CACHE_PREFIX } from '@/lib/api/cache'
import { requireSupabase } from '@/lib/supabase'
import type { SourceRow } from '@/types/database'

export interface BeginSourceInput {
  projectId: string
  fileName: string
  mime: string
  sizeBytes: number
}

export async function listSources(projectId: string): Promise<SourceRow[]> {
  const { data, error } = await requireSupabase()
    .from('sources')
    .select('*')
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })

  if (error) {
    fail(error)
  }

  return data
}

/**
 * Starts an upload. Re-importing the same file name reuses its source row so a
 * project has one source per uploaded file, with a fresh record count.
 */
export async function beginSource(input: BeginSourceInput): Promise<string> {
  const client = requireSupabase()

  const { data: existing, error } = await client
    .from('sources')
    .select('id')
    .eq('project_id', input.projectId)
    .eq('kind', 'upload')
    .eq('name', input.fileName)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()

  if (error) {
    fail(error)
  }

  if (existing) {
    const { error: updateError } = await client
      .from('sources')
      .update({
        file_name: input.fileName,
        mime: input.mime,
        size_bytes: input.sizeBytes,
        status: 'importing',
        error: null,
      })
      .eq('id', existing.id)

    if (updateError) {
      fail(updateError)
    }

    return existing.id
  }

  const { data, error: insertError } = await client
    .from('sources')
    .insert({
      project_id: input.projectId,
      kind: 'upload',
      name: input.fileName,
      file_name: input.fileName,
      mime: input.mime,
      size_bytes: input.sizeBytes,
      status: 'importing',
      record_count: 0,
    })
    .select('id')
    .single()

  if (insertError) {
    fail(insertError)
  }

  return data.id
}

export async function finishSource(sourceId: string, recordCount: number): Promise<void> {
  const { error } = await requireSupabase()
    .from('sources')
    .update({ record_count: recordCount, status: 'ready', error: null })
    .eq('id', sourceId)

  if (error) {
    fail(error)
  }
}

/** Best effort: never mask the original import failure. */
export async function markSourceFailed(sourceId: string, message: string): Promise<void> {
  await requireSupabase()
    .from('sources')
    .update({ status: 'failed', error: message })
    .eq('id', sourceId)
}

/** Deletes a source and every record that came from it. */
export async function deleteSource(
  sourceId: string,
  projectId: string,
): Promise<{ deletedRecords: number }> {
  const client = requireSupabase()

  const { count, error: countError } = await client
    .from('records')
    .select('*', { count: 'exact', head: true })
    .eq('project_id', projectId)
    .eq('source_id', sourceId)

  if (countError) {
    fail(countError)
  }

  const { error: recordsError } = await client
    .from('records')
    .delete()
    .eq('project_id', projectId)
    .eq('source_id', sourceId)

  if (recordsError) {
    fail(recordsError)
  }

  const { error: sourceError } = await client.from('sources').delete().eq('id', sourceId)

  if (sourceError) {
    fail(sourceError)
  }

  invalidateCache(PROJECT_CACHE_PREFIX)

  return { deletedRecords: count ?? 0 }
}
