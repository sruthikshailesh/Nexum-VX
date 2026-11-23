import { describe, expect, it } from 'vitest'
import {
  kindChip,
  statusChip,
  implementationChip,
  applyFilters,
  groupByMonth,
} from './helpers'
import type { DecisionItem } from '@/lib/api/decisions'

function item(overrides: Partial<DecisionItem> = {}): DecisionItem {
  return {
    id: 'd1',
    projectId: 'p1',
    kind: 'decided',
    status: 'candidate',
    title: 'Test',
    summary: null,
    rationale: null,
    decidedAt: '2026-03-10',
    owner: 'Arjun',
    strength: 'strong',
    origin: 'detected',
    subject: 'elasticsearch',
    evidenceHash: null,
    supersededBy: null,
    supersededByTitle: null,
    reviewNote: null,
    reviewedAt: null,
    resolvedAt: null,
    createdAt: '2026-03-01',
    updatedAt: '2026-03-01',
    sources: [],
    implementation: [],
    implementationStatus: 'none',
    caveat: null,
    relatedFindings: [],
    ...overrides,
  }
}

describe('decision helpers', () => {
  it('maps chips', () => {
    expect(kindChip('open').tone).toBe('gold')
    expect(statusChip('accepted').tone).toBe('green')
    expect(implementationChip('code_recorded').label).toBe('Merged code recorded')
  })

  it('filters by status', () => {
    const items = [item({ id: 'a', status: 'candidate' }), item({ id: 'b', status: 'accepted' })]
    const filtered = applyFilters(items, {
      status: 'accepted',
      kind: 'all',
      implementation: 'all',
      search: '',
    })
    expect(filtered.map((i) => i.id)).toEqual(['b'])
  })

  it('groups by month', () => {
    const items = [item({ id: 'a', decidedAt: '2026-03-10' }), item({ id: 'b', decidedAt: '2026-03-15' })]
    const groups = groupByMonth(items)
    expect(groups).toHaveLength(1)
    expect(groups[0].items).toHaveLength(2)
  })


})
