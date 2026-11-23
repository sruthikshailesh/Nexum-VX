import { describe, it, expect } from 'vitest'
import { runRules } from '../index.ts'
import type { EngineRecord } from '../types.ts'

function rec(partial: Partial<EngineRecord> & Pick<EngineRecord, 'ref_id' | 'type'>): EngineRecord {
  return {
    ref_id: partial.ref_id,
    type: partial.type,
    title: partial.title ?? partial.ref_id,
    body: partial.body ?? null,
    status: partial.status ?? null,
    owner: partial.owner ?? null,
    occurred_at: partial.occurred_at ?? '2026-02-01T00:00:00.000Z',
    metadata: partial.metadata ?? { related: [], blocked_by: [] },
  }
}

describe('one-directional links', () => {
  it('incomplete_work fires when a PR lists an issue (issue does not list PR)', () => {
    const records: EngineRecord[] = [
      rec({ ref_id: 'ISSUE-010', type: 'issue', status: 'open', title: 'Stripe webhook handling', occurred_at: '2026-02-01T00:00:00.000Z' }),
      rec({ ref_id: 'PR-010', type: 'pr', status: 'draft', title: 'Stripe webhook handler (wip)', occurred_at: '2026-02-02T00:00:00.000Z', metadata: { related: ['ISSUE-010'], blocked_by: [] } }),
    ]
    const res = runRules(records)
    expect(res.findings.some((f) => f.rule_id === 'incomplete_work')).toBe(true)
  })

  it('verified_resolution fires when a PR lists a closed issue (issue does not list PR)', () => {
    const records: EngineRecord[] = [
      rec({ ref_id: 'ISSUE-020', type: 'issue', status: 'closed', title: 'Done thing', occurred_at: '2026-02-01T00:00:00.000Z' }),
      rec({ ref_id: 'PR-020', type: 'pr', status: 'merged', title: 'Merged pr', occurred_at: '2026-02-02T00:00:00.000Z', metadata: { related: ['ISSUE-020'], blocked_by: [] } }),
    ]
    const res = runRules(records)
    expect(res.findings.some((f) => f.rule_id === 'verified_resolution')).toBe(true)
  })

  it('owner_mismatch fires when a task lists an issue (issue does not list task)', () => {
    const records: EngineRecord[] = [
      rec({ ref_id: 'ISSUE-050', type: 'issue', owner: 'Alice', status: 'open' }),
      rec({ ref_id: 'TASK-050', type: 'task', owner: 'Bob', status: 'open', metadata: { related: ['ISSUE-050'], blocked_by: [] } }),
    ]
    const res = runRules(records)
    expect(res.findings.some((f) => f.rule_id === 'owner_mismatch')).toBe(true)
  })

  it('owner_mismatch does NOT fire when an owner is missing (one-directional)', () => {
    const records: EngineRecord[] = [
      rec({ ref_id: 'ISSUE-051', type: 'issue', owner: null, status: 'open' }),
      rec({ ref_id: 'TASK-051', type: 'task', owner: 'Bob', status: 'open', metadata: { related: ['ISSUE-051'], blocked_by: [] } }),
    ]
    const res = runRules(records)
    expect(res.findings.some((f) => f.rule_id === 'owner_mismatch')).toBe(false)
  })

  it('missing_rationale fires when a commit lists a PR only', () => {
    const records: EngineRecord[] = [
      rec({ ref_id: 'PR-040', type: 'pr', status: 'open', title: 'Update payment validation', body: 'changes payment validation logic', occurred_at: '2026-02-01T00:00:00.000Z' }),
      rec({ ref_id: 'COMMIT-040', type: 'commit', status: null, title: 'tighten validation', body: 'updated validation schema', occurred_at: '2026-02-02T00:00:00.000Z', metadata: { related: ['PR-040'], blocked_by: [] } }),
    ]
    const res = runRules(records)
    expect(res.findings.some((f) => f.rule_id === 'missing_rationale')).toBe(true)
  })

  it('blocked_dependency fires for one-directional blocked_by (already covered)', () => {
    const records: EngineRecord[] = [
      rec({ ref_id: 'TASK-060', type: 'task', status: 'blocked', metadata: { related: ['TASK-061'], blocked_by: ['TASK-061'] } }),
      rec({ ref_id: 'TASK-061', type: 'task', status: 'open' }),
    ]
    const res = runRules(records)
    expect(res.findings.some((f) => f.rule_id === 'blocked_dependency')).toBe(true)
  })

  it('document and meeting linked from one side share a component', () => {
    const records: EngineRecord[] = [
      rec({ ref_id: 'DOC-070', type: 'document', status: 'published', body: 'mentions payment', occurred_at: '2026-02-01T00:00:00.000Z' }),
      rec({ ref_id: 'MEETING-070', type: 'meeting', status: null, body: 'discusses payment', occurred_at: '2026-02-02T00:00:00.000Z', metadata: { related: ['DOC-070'], blocked_by: [] } }),
    ]
    const res = runRules(records)
    // edge exists one-directionally: no crash, and graph has 1 edge
    expect(res.stats.edges).toBe(1)
  })
})