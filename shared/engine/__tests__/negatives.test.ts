import { describe, it, expect } from 'vitest'
import { runRules } from '../index.ts'

function rec(overrides: Record<string, unknown> = {}) {
  return {
    ref_id: 'X-001',
    type: 'document',
    title: '',
    body: '',
    status: 'published',
    owner: 'A',
    occurred_at: '2026-01-01T00:00:00.000Z',
    metadata: { related: [], blocked_by: [] },
    ...overrides,
  }
}

describe('engine negatives', () => {
  it('empty array no throw', () => {
    expect(() => runRules([])).not.toThrow()
    expect(runRules([]).findings).toEqual([])
  })
  it('null dates / empty bodies no throw', () => {
    const r = [
      rec({ ref_id: 'A-001', occurred_at: null, body: null, title: null }),
      rec({ ref_id: 'B-001', type: 'issue', occurred_at: null, body: '' }),
    ]
    expect(() => runRules(r as unknown as Parameters<typeof runRules>[0])).not.toThrow()
  })
  it('determinism twice', () => {
    const r = [rec({ ref_id: 'A-001' }), rec({ ref_id: 'B-001', type: 'issue' })]
    expect(JSON.stringify(runRules(r as unknown as Parameters<typeof runRules>[0]))).toBe(JSON.stringify(runRules(r as unknown as Parameters<typeof runRules>[0])))
  })
})