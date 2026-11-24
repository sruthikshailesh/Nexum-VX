import { describe, expect, it } from 'vitest'
import {
  linkCoverage,
  openConflicts,
  ratio,
  reviewProgress,
  verifiedShare,
  formatPercent,
} from '@/lib/overview/ratios'
import type { OverviewFinding, OverviewRecord } from '@/lib/overview/types'

function record(partial: Partial<OverviewRecord> & { refId: string }): OverviewRecord {
  return {
    type: 'document',
    title: partial.refId,
    body: null,
    metadata: null,
    status: null,
    owner: null,
    occurredAt: null,
    updatedAt: null,
    ...partial,
  }
}

function finding(partial: Partial<OverviewFinding> = {}): OverviewFinding {
  return {
    id: partial.id ?? 'f1',
    title: 'Finding',
    state: 'verified',
    reviewStatus: 'pending',
    resolvedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  }
}

describe('ratio', () => {
  it('returns null for a zero denominator', () => {
    expect(ratio(0, 0)).toBeNull()
  })

  it('clamps to a 0..1 share', () => {
    expect(ratio(1, 4)).toBe(0.25)
    expect(ratio(5, 4)).toBe(1)
  })

  it('formats missing ratios as a muted dash', () => {
    expect(formatPercent(null)).toBe('—')
    expect(formatPercent(0.5)).toBe('50%')
  })
})

describe('linkCoverage', () => {
  it('counts records connected by the shared edge builder', () => {
    const coverage = linkCoverage([
      record({ refId: 'DOC-001', title: 'Plan', body: 'Follows DOC-002' }),
      record({ refId: 'DOC-002', title: 'Detail' }),
      record({ refId: 'DOC-003', title: 'Alone' }),
    ])

    expect(coverage).toBeCloseTo(2 / 3)
  })

  it('counts metadata.related links too', () => {
    expect(
      linkCoverage([
        record({ refId: 'DOC-001', metadata: { related: ['DOC-002'] } }),
        record({ refId: 'DOC-002' }),
      ]),
    ).toBe(1)
  })

  it('returns 0 when nothing is linked and null when there are no records', () => {
    expect(linkCoverage([record({ refId: 'A-1' }), record({ refId: 'B-1' })])).toBe(0)
    expect(linkCoverage([])).toBeNull()
  })

  it('does not count relationships that exist only inside a finding', () => {
    // DOC-001 and ISSUE-005 share a finding but reference nothing; coverage is
    // still 0 because only reference and blocked_by links count.
    expect(
      linkCoverage([
        record({ refId: 'DOC-001', title: 'Plan' }),
        record({ refId: 'ISSUE-005', title: 'Remove Elasticsearch' }),
      ]),
    ).toBe(0)
  })
})

describe('openConflicts', () => {
  it('counts only pending, conflicting, unresolved findings', () => {
    const conflicts = openConflicts([
      finding({ id: 'a', state: 'conflicting', reviewStatus: 'pending' }),
      finding({ id: 'b', state: 'conflicting', reviewStatus: 'accepted' }),
      finding({ id: 'c', state: 'conflicting', reviewStatus: 'corrected' }),
      finding({
        id: 'd',
        state: 'conflicting',
        reviewStatus: 'pending',
        resolvedAt: '2026-01-02T00:00:00.000Z',
      }),
      finding({ id: 'e', state: 'unknown', reviewStatus: 'pending' }),
    ])

    expect(conflicts.map((item) => item.id)).toEqual(['a'])
  })

  it('agrees with the sidebar badge predicate on an empty set', () => {
    expect(openConflicts([])).toEqual([])
  })
})

describe('reviewProgress and verifiedShare', () => {
  it('returns null when there are no open findings', () => {
    expect(reviewProgress([])).toBeNull()
    expect(verifiedShare([finding({ resolvedAt: '2026-01-02T00:00:00.000Z' })])).toBeNull()
  })

  it('ignores resolved findings', () => {
    const progress = reviewProgress([
      finding({ id: 'a', reviewStatus: 'accepted' }),
      finding({ id: 'b', reviewStatus: 'pending' }),
      finding({ id: 'c', reviewStatus: 'rejected', resolvedAt: '2026-01-03T00:00:00.000Z' }),
    ])

    expect(progress).toBe(0.5)
  })

  it('counts verified open findings', () => {
    const share = verifiedShare([
      finding({ id: 'a', state: 'verified' }),
      finding({ id: 'b', state: 'conflicting' }),
      finding({ id: 'c', state: 'verified' }),
      finding({ id: 'd', state: 'verified', resolvedAt: '2026-01-01T00:00:00.000Z' }),
    ])

    expect(share).toBeCloseTo(2 / 3)
  })
})
