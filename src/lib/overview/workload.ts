import type { OverviewRecord } from '@/lib/overview/types'

export const UNASSIGNED_OWNER = 'Unassigned'

export interface WorkloadBucket {
  owner: string
  count: number
}

export interface WorkloadSummary {
  buckets: WorkloadBucket[]
  /** Owners beyond the visible top N. */
  more: number
  total: number
}

const TERMINAL_STATUSES = new Set([
  'done',
  'closed',
  'completed',
  'complete',
  'resolved',
  'merged',
  'cancelled',
  'canceled',
  'declined',
  'abandoned',
])

export function isTerminalStatus(status: string | null): boolean {
  if (!status) return false
  return TERMINAL_STATUSES.has(status.trim().toLowerCase())
}

function isOpenWork(record: OverviewRecord): boolean {
  if (record.type !== 'issue' && record.type !== 'task' && record.type !== 'pr') {
    return false
  }

  if (isTerminalStatus(record.status)) {
    return false
  }

  return true
}

/**
 * Open issues, tasks and pull requests per owner. An unmerged PR with a
 * terminal-looking status is still work in flight, but the shared terminal list
 * is applied to every type so "merged" PRs are excluded consistently.
 */
export function workloadByOwner(
  records: OverviewRecord[],
  limit = 5,
): WorkloadSummary {
  const counts = new Map<string, number>()
  const openWork = records.filter(isOpenWork)

  for (const record of openWork) {
    const owner = record.owner?.trim() || UNASSIGNED_OWNER
    counts.set(owner, (counts.get(owner) ?? 0) + 1)
  }

  const sorted = [...counts.entries()]
    .map(([owner, count]) => ({ owner, count }))
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count
      return a.owner.localeCompare(b.owner)
    })

  const visible = Math.max(0, Math.floor(limit))

  return {
    buckets: sorted.slice(0, visible),
    more: Math.max(0, sorted.length - visible),
    total: openWork.length,
  }
}
