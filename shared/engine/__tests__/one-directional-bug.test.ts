import { describe, it, expect } from 'vitest'
import { runRules } from '../index.ts'
import type { EngineRecord } from '../types.ts'

const records: EngineRecord[] = [
  {
    ref_id: 'DOC-100',
    type: 'document',
    title: 'Payments doc',
    body: null,
    status: 'published',
    owner: 'Test',
    occurred_at: '2026-02-01T00:00:00.000Z',
    metadata: { related: [], blocked_by: [] },
  },
  {
    ref_id: 'ISSUE-100',
    type: 'issue',
    title: 'Refund retries double charge',
    body: null,
    status: 'open',
    owner: 'Alice',
    occurred_at: '2026-02-02T00:00:00.000Z',
    metadata: { related: ['DOC-100'], blocked_by: [] },
  },
  {
    ref_id: 'MEETING-100',
    type: 'meeting',
    title: 'Refund retry review',
    body: null,
    status: null,
    owner: 'Test',
    occurred_at: '2026-02-02T00:00:00.000Z',
    metadata: { related: ['DOC-100', 'ISSUE-100'], blocked_by: [] },
  },
  {
    ref_id: 'TASK-100',
    type: 'task',
    title: 'Reconcile refund ledger',
    body: null,
    status: 'blocked',
    owner: 'Bob',
    occurred_at: '2026-02-03T00:00:00.000Z',
    metadata: { related: ['ISSUE-100', 'TASK-101'], blocked_by: ['TASK-101'] },
  },
  {
    ref_id: 'TASK-101',
    type: 'task',
    title: 'Provision refund ledger',
    body: null,
    status: 'open',
    owner: 'Bob',
    occurred_at: '2026-02-03T00:00:00.000Z',
    metadata: { related: [], blocked_by: [] },
  },
]

describe('one-directional bug repro', () => {
  it('produces blocked_dependency and owner_mismatch', () => {
    const res = runRules(records)
    const fps = res.findings.map((f) => `${f.rule_id}:${f.state}`).sort()
    expect(fps).toEqual(['blocked_dependency:partial', 'owner_mismatch:conflicting'].sort())
  })
})