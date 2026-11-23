import { buildEdges } from '@shared/engine/graph.ts'
import type { EdgeRecord } from '@shared/engine/graph.ts'

/** Minimal shape needed to count links: a ref and its record metadata/title/body. */
export interface LinkSource {
  ref_id: string | null
  title?: string | null
  body?: string | null
  metadata?: unknown
}

function metadataObject(metadata: unknown): Record<string, unknown> | null {
  if (metadata === null || metadata === undefined) return null
  if (typeof metadata !== 'object' || Array.isArray(metadata)) return null
  return metadata as Record<string, unknown>
}

/**
 * Connections between records, counted with the exact same edge-building logic
 * the analysis engine uses (metadata.related, metadata.blocked_by, and ref IDs
 * mentioned in title/body). Undirected unique pairs where both refs exist.
 */
export function countLinks(records: LinkSource[]): number {
  const edgeRecords: EdgeRecord[] = records.map((record) => ({
    ref_id: record.ref_id,
    title: record.title ?? null,
    body: record.body ?? null,
    metadata: metadataObject(record.metadata),
  }))

  return buildEdges(edgeRecords).edges.size
}