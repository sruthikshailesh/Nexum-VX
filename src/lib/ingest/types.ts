import type { Json, RecordType } from '@/types/database'

/** Metadata written to `records.metadata` by the parsers. */
export interface NormalisedMetadata {
  related: string[]
  blocked_by: string[]
  [key: string]: Json | undefined
}

/** A parsed record, shaped like a `records` insert without project/source IDs. */
export interface NormalisedRecord {
  ref_id: string
  type: RecordType
  title: string
  body: string | null
  status: string | null
  owner: string | null
  occurred_at: string | null
  metadata: NormalisedMetadata
}

export interface ParseResult {
  records: NormalisedRecord[]
  warnings: string[]
  /** Row-level rejections (for example an unknown explicit type). */
  errors: string[]
  /** Rows that were read but not turned into records. */
  skipped: number
}

/** Types a file may state explicitly; anything else rejects the row. */
export const ALLOWED_RECORD_TYPES = ['document', 'meeting', 'issue', 'task', 'pr', 'commit'] as const

export const ALLOWED_RECORD_TYPES_LABEL = ALLOWED_RECORD_TYPES.join(', ')

export const MAX_FILE_BYTES = 2 * 1024 * 1024
export const MAX_FILES_PER_BATCH = 20
export const ACCEPTED_EXTENSIONS = ['.md', '.markdown', '.json', '.csv'] as const
