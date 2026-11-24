import { buildEdges } from '@shared/engine/graph.ts'
import type { EdgeRecord } from '@shared/engine/graph.ts'
import type { OverviewFinding, OverviewRecord } from '@/lib/overview/types'

/**
 * Ratios used by the Knowledge health card. Every value is null when the
 * denominator is zero, so the card shows a muted dash instead of a fake 0%.
 */
export function ratio(part: number, whole: number): number | null {
  if (!Number.isFinite(part) || !Number.isFinite(whole) || whole <= 0) {
    return null
  }

  return Math.min(1, Math.max(0, part / whole))
}

export function formatPercent(value: number | null): string {
  return value === null ? '—' : `${Math.round(value * 100)}%`
}

function metadataObject(metadata: unknown): Record<string, unknown> | null {
  if (metadata === null || metadata === undefined) return null
  if (typeof metadata !== 'object' || Array.isArray(metadata)) return null
  return metadata as Record<string, unknown>
}

/**
 * Share of records with at least one link. Links come from the shared edge
 * builder, so the number matches the Knowledge Map and the analysis engine.
 */
export function linkCoverage(records: OverviewRecord[]): number | null {
  const withRef = records.filter((record) => record.refId.trim().length > 0)
  const denominator = withRef.length

  if (denominator === 0) {
    return null
  }

  const edgeRecords: EdgeRecord[] = withRef.map((record) => ({
    ref_id: record.refId,
    title: record.title,
    body: record.body,
    metadata: metadataObject(record.metadata),
  }))

  const { edges } = buildEdges(edgeRecords)
  const linkedRefs = new Set<string>()

  for (const key of edges) {
    const [a, b] = key.split('|')
    linkedRefs.add(a)
    linkedRefs.add(b)
  }

  const linked = withRef.filter((record) => linkedRefs.has(record.refId)).length
  return ratio(linked, denominator)
}

export function openFindings(findings: OverviewFinding[]): OverviewFinding[] {
  return findings.filter((finding) => !finding.resolvedAt)
}

/**
 * The Open Conflicts number: pending, conflicting and unresolved. The sidebar
 * badge uses the same predicate, so the two counts never diverge.
 */
export function openConflicts(findings: OverviewFinding[]): OverviewFinding[] {
  return findings.filter(
    (finding) =>
      !finding.resolvedAt &&
      finding.reviewStatus === 'pending' &&
      finding.state === 'conflicting',
  )
}

/** Reviewed open findings over all open findings. */
export function reviewProgress(findings: OverviewFinding[]): number | null {
  const open = openFindings(findings)
  const reviewed = open.filter((finding) => finding.reviewStatus !== 'pending').length
  return ratio(reviewed, open.length)
}

/** Verified open findings over all open findings. */
export function verifiedShare(findings: OverviewFinding[]): number | null {
  const open = openFindings(findings)
  const verified = open.filter((finding) => finding.state === 'verified').length
  return ratio(verified, open.length)
}

/** Count of open findings in each evidence state, for the SegmentedBar. */
export function openFindingStates(findings: OverviewFinding[]): {
  verified: number
  partial: number
  conflicting: number
  unknown: number
} {
  const counts = { verified: 0, partial: 0, conflicting: 0, unknown: 0 }

  for (const finding of openFindings(findings)) {
    counts[finding.state] += 1
  }

  return counts
}
