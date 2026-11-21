import { getApiErrorMessage, fail } from '@/lib/api/client'
import { beginSource, finishSource, markSourceFailed } from '@/lib/api/sources'
import type { NormalisedRecord } from '@/lib/ingest/types'
import { requireSupabase } from '@/lib/supabase'
import type { RecordInsert } from '@/types/database'

export const IMPORT_BATCH_SIZE = 100

export interface ImportFileInput {
  projectId: string
  fileName: string
  mime: string
  sizeBytes: number
  records: NormalisedRecord[]
}

export interface ImportFileResult {
  sourceId: string
  /** Records that did not exist in the project before this import. */
  created: number
  /** Records that already existed and were updated by the upsert. */
  updated: number
}

async function findExistingRefs(projectId: string, refs: string[]): Promise<Set<string>> {
  const client = requireSupabase()
  const unique = [...new Set(refs)]
  const found = new Set<string>()

  for (let index = 0; index < unique.length; index += IMPORT_BATCH_SIZE) {
    const chunk = unique.slice(index, index + IMPORT_BATCH_SIZE)

    const { data, error } = await client
      .from('records')
      .select('ref_id')
      .eq('project_id', projectId)
      .in('ref_id', chunk)

    if (error) {
      fail(error)
    }

    for (const row of data) {
      if (row.ref_id) {
        found.add(row.ref_id)
      }
    }
  }

  return found
}

function toInsertRows(
  projectId: string,
  sourceId: string,
  records: NormalisedRecord[],
): RecordInsert[] {
  return records.map((record) => ({
    project_id: projectId,
    source_id: sourceId,
    ref_id: record.ref_id,
    type: record.type,
    title: record.title,
    body: record.body,
    status: record.status,
    owner: record.owner,
    occurred_at: record.occurred_at,
    metadata: record.metadata,
  }))
}

/**
 * Imports one parsed file: source row, upserted records (batches of 100) and a
 * final source update. On failure the source is marked failed and the error is
 * rethrown so the caller can continue with the next file.
 */
export async function importRecords(input: ImportFileInput): Promise<ImportFileResult> {
  const sourceId = await beginSource({
    projectId: input.projectId,
    fileName: input.fileName,
    mime: input.mime,
    sizeBytes: input.sizeBytes,
  })

  try {
    if (input.records.length === 0) {
      throw new Error('This file contains no records to import.')
    }

    const existing = await findExistingRefs(
      input.projectId,
      input.records.map((record) => record.ref_id),
    )
    const created = input.records.filter((record) => !existing.has(record.ref_id)).length
    const updated = input.records.length - created
    const rows = toInsertRows(input.projectId, sourceId, input.records)
    const client = requireSupabase()

    for (let index = 0; index < rows.length; index += IMPORT_BATCH_SIZE) {
      const { error } = await client
        .from('records')
        .upsert(rows.slice(index, index + IMPORT_BATCH_SIZE), {
          onConflict: 'project_id,ref_id',
        })

      if (error) {
        fail(error)
      }
    }

    await finishSource(sourceId, input.records.length)

    return { sourceId, created, updated }
  } catch (error) {
    await markSourceFailed(sourceId, getApiErrorMessage(error))
    throw error
  }
}
