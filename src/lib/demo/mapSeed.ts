import type { RecordInsert } from '../../types/database.ts'
import { normaliseRef } from '../../../shared/engine/refs.ts'
import type { ShopsphereSeedRecord } from '../../data/shopsphereSeed.ts'

export type SeedRecord = ShopsphereSeedRecord

const VALID_RECORD_TYPES = ['document', 'meeting', 'issue', 'task', 'pr', 'commit'] as const

export function normaliseType(raw: unknown): string {
  const value = String(raw ?? '').trim()
  const cleaned = value.toLowerCase().replace(/[\s_-]+/g, '')

  if (cleaned === 'pullrequest' || cleaned === 'pr') {
    return 'pr'
  }

  if (cleaned === 'doc') {
    return 'document'
  }

  return value.toLowerCase()
}

export function toRecordInsert(
  seed: ShopsphereSeedRecord,
  projectId: string,
  sourceId: string,
): RecordInsert {
  const type = normaliseType(seed.type)

  if (!(VALID_RECORD_TYPES as readonly string[]).includes(type)) {
    throw new Error(
      `Invalid record_type "${type}" (from "${seed.type}") for ${seed.ref_id}; expected one of ${VALID_RECORD_TYPES.join(', ')}`,
    )
  }

  const occurred_at = seed.date ? new Date(seed.date).toISOString() : null

  const row: RecordInsert = {
    project_id: projectId,
    source_id: sourceId,
    ref_id: normaliseRef(seed.ref_id),
    type: type as RecordInsert['type'],
    title: seed.title,
    body: seed.content,
    status: seed.status ?? null,
    owner: seed.owner,
    occurred_at,
    metadata: {
      related: (seed.references ?? []).map((ref) => normaliseRef(ref)),
      blocked_by: (seed.blocked_by ?? []).map((ref) => normaliseRef(ref)),
    },
  }

  return row
}
