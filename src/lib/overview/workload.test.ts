import { describe, expect, it } from 'vitest'
import { UNASSIGNED_OWNER, isTerminalStatus, workloadByOwner } from '@/lib/overview/workload'
import type { OverviewRecord } from '@/lib/overview/types'

function record(partial: Partial<OverviewRecord> & { refId: string }): OverviewRecord {
  return {
    type: 'issue',
    title: partial.refId,
    body: null,
    metadata: null,
    status: 'open',
    owner: null,
    occurredAt: null,
    updatedAt: null,
    ...partial,
  }
}

describe('isTerminalStatus', () => {
  it('recognises terminal statuses case-insensitively', () => {
    expect(isTerminalStatus('Done')).toBe(true)
    expect(isTerminalStatus(' merged ')).toBe(true)
    expect(isTerminalStatus('in progress')).toBe(false)
    expect(isTerminalStatus(null)).toBe(false)
  })
})

describe('workloadByOwner', () => {
  it('counts open issues, tasks and unmerged PRs only', () => {
    const summary = workloadByOwner([
      record({ refId: 'I-1', owner: 'Asha' }),
      record({ refId: 'T-1', type: 'task', owner: 'Asha' }),
      record({ refId: 'P-1', type: 'pr', owner: 'Asha', status: 'review' }),
      record({ refId: 'P-2', type: 'pr', owner: 'Asha', status: 'merged' }),
      record({ refId: 'I-2', owner: 'Asha', status: 'closed' }),
      record({ refId: 'D-1', type: 'document', owner: 'Asha' }),
    ])

    expect(summary.total).toBe(3)
    expect(summary.buckets).toEqual([{ owner: 'Asha', count: 3 }])
  })

  it('buckets unowned work under Unassigned', () => {
    const summary = workloadByOwner([record({ refId: 'I-1', owner: null })])
    expect(summary.buckets[0]).toEqual({ owner: UNASSIGNED_OWNER, count: 1 })
  })

  it('sorts ties by name and reports owners beyond the limit', () => {
    const summary = workloadByOwner(
      [
        record({ refId: 'I-1', owner: 'Zoe' }),
        record({ refId: 'I-2', owner: 'Asha' }),
        record({ refId: 'I-3', owner: 'Mika' }),
        record({ refId: 'I-4', owner: 'Mika' }),
      ],
      2,
    )

    expect(summary.buckets).toEqual([
      { owner: 'Mika', count: 2 },
      { owner: 'Asha', count: 1 },
    ])
    expect(summary.more).toBe(1)
    expect(summary.total).toBe(4)
  })
})
