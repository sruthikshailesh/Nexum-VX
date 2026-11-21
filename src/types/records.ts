import type { Json, RecordType } from '@/types/database'

/** A record row as listed in tables and timelines (no body). */
export interface RecordListItem {
  id: string
  refId: string
  type: RecordType
  title: string
  status: string | null
  owner: string | null
  occurredAt: string | null
  sourceId: string | null
}

/** Everything the record drawer needs. */
export interface RecordDetail {
  refId: string
  type: RecordType
  title: string
  body: string | null
  status: string | null
  owner: string | null
  occurredAt: string | null
  related: string[]
  metadata: Json
  sourceName: string | null
}
