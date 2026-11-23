import { describe, it, expect } from 'vitest'
import { countLinks } from './links'
import { runRules } from '../../shared/engine/index.ts'
import type { EngineRecord } from '../../shared/engine/types.ts'
import { SHOPSPHERE_SEED } from '../data/shopsphereSeed.ts'
import { toRecordInsert } from './demo/mapSeed.ts'

function toEngine(seed: (typeof SHOPSPHERE_SEED)[number]) {
  const row = toRecordInsert(seed, 'project', 'source')
  return {
    ref_id: row.ref_id as string,
    type: row.type as string,
    title: row.title as string,
    body: row.body as string,
    status: row.status as string,
    owner: row.owner as string,
    occurred_at: row.occurred_at as string,
    metadata: row.metadata as Record<string, unknown>,
  }
}

const fiveRecords: EngineRecord[] = [
  { ref_id: 'DOC-100', type: 'document', title: 'Payments doc', body: null, status: 'published', owner: 'Test', occurred_at: '2026-02-01T00:00:00.000Z', metadata: { related: [], blocked_by: [] } },
  { ref_id: 'ISSUE-100', type: 'issue', title: 'Refund retries double charge', body: null, status: 'open', owner: 'Alice', occurred_at: '2026-02-02T00:00:00.000Z', metadata: { related: ['DOC-100'], blocked_by: [] } },
  { ref_id: 'MEETING-100', type: 'meeting', title: 'Refund retry review', body: null, status: null, owner: 'Test', occurred_at: '2026-02-02T00:00:00.000Z', metadata: { related: ['DOC-100', 'ISSUE-100'], blocked_by: [] } },
  { ref_id: 'TASK-100', type: 'task', title: 'Reconcile refund ledger', body: null, status: 'blocked', owner: 'Bob', occurred_at: '2026-02-03T00:00:00.000Z', metadata: { related: ['ISSUE-100', 'TASK-101'], blocked_by: ['TASK-101'] } },
  { ref_id: 'TASK-101', type: 'task', title: 'Provision refund ledger', body: null, status: 'open', owner: 'Bob', occurred_at: '2026-02-03T00:00:00.000Z', metadata: { related: [], blocked_by: [] } },
]

describe('links.ts matches engine graph edge count', () => {
  it('demo seed', () => {
    const engineRecords = SHOPSPHERE_SEED.map(toEngine)
    const links = countLinks(engineRecords.map((r) => ({ ref_id: r.ref_id, title: r.title, body: r.body, metadata: r.metadata })))
    const edges = runRules(engineRecords as EngineRecord[]).stats.edges
    expect(links).toBe(edges)
  })

  it('five records', () => {
    const links = countLinks(fiveRecords.map((r) => ({ ref_id: r.ref_id, title: r.title, body: r.body, metadata: r.metadata })))
    const edges = runRules(fiveRecords).stats.edges
    expect(links).toBe(edges)
  })
})