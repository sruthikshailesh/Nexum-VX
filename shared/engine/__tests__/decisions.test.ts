import { describe, expect, it } from 'vitest'
import { SHOPSPHERE_SEED } from '@/data/shopsphereSeed'
import { toRecordInsert } from '@/lib/demo/mapSeed'
import { detectDecisions, type DecisionRecord } from '@shared/engine/decisions/index.ts'
import { DEPLOYMENT_CAVEAT } from '@shared/engine/decisions/config.ts'

function demoRecords(): DecisionRecord[] {
  return SHOPSPHERE_SEED.map((seed) => {
    const row = toRecordInsert(seed, 'project', 'source')

    return {
      ref_id: row.ref_id as string,
      type: row.type as string,
      title: row.title,
      body: row.body ?? null,
      status: row.status ?? null,
      owner: row.owner ?? null,
      occurred_at: row.occurred_at ?? null,
      metadata:
        row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata)
          ? (row.metadata as Record<string, unknown>)
          : null,
    }
  })
}

function record(overrides: Partial<DecisionRecord> & Pick<DecisionRecord, 'ref_id'>): DecisionRecord {
  return {
    type: 'issue',
    title: 'Placeholder record',
    body: null,
    status: 'open',
    owner: 'Sam',
    occurred_at: '2026-01-01',
    metadata: null,
    ...overrides,
  }
}

describe('decision detector', () => {
  it('finds exactly the two demo decisions', () => {
    const result = detectDecisions(demoRecords())

    expect(result.scanned).toBe(11)
    expect(result.decisions).toHaveLength(2)

    const elastic = result.decisions[0]
    expect(elastic.kind).toBe('decided')
    expect(elastic.sources.map((source) => source.ref_id)).toEqual(['MEETING-002', 'ISSUE-005'])
    expect(elastic.subject).toContain('elasticsearch')
    expect(elastic.implementation).toBe('code_recorded')
    expect(elastic.implementation_records.map((item) => item.ref_id)).toEqual([
      'COMMIT-005',
      'PR-005',
    ])
    expect(elastic.caveat).toBe(DEPLOYMENT_CAVEAT)
    expect(elastic.decided_at).toBe('2026-03-10')
    expect(elastic.owner_recorded).toBe('Arjun')
    expect(elastic.title).toBe(
      'Team discusses decommissioning Elasticsearch in favour of Postgres full-text search.',
    )

    const idempotency = result.decisions[1]
    expect(idempotency.kind).toBe('open')
    expect(idempotency.sources.map((source) => source.ref_id)).toEqual(['ISSUE-009'])
    expect(idempotency.owner_recorded).toBe('Kavya')
    expect(idempotency.implementation).toBe('none')
    expect(idempotency.title).toBe('Open: Idempotency handling is still to be decided.')
  })

  it('keeps every excerpt verbatim', () => {
    const records = demoRecords()
    const texts = new Map(
      records.map((item) => [item.ref_id, `${item.title}\n${item.body ?? ''}`]),
    )

    for (const decision of detectDecisions(records).decisions) {
      for (const source of decision.sources) {
        expect(texts.get(source.ref_id)).toContain(source.excerpt)
      }
    }
  })

  it('lets an open marker win over "decided"', () => {
    const result = detectDecisions([
      record({
        ref_id: 'ISSUE-100',
        body: 'Idempotency handling is still to be decided.',
      }),
    ])

    expect(result.decisions).toHaveLength(1)
    expect(result.decisions[0].kind).toBe('open')
    expect(result.decisions[0].title).toMatch(/^Open: /)
  })

  it('skips hypothetical sentences', () => {
    const result = detectDecisions([
      record({
        ref_id: 'ISSUE-101',
        body: 'We are considering whether to migrate to Postgres. If we might switch to Postgres, we may agree.',
      }),
    ])

    expect(result.decisions).toHaveLength(0)
  })

  it('does not merge records that share a token but are not connected', () => {
    const result = detectDecisions([
      record({
        ref_id: 'ISSUE-102',
        body: 'Agreed to adopt the billing ledger service.',
      }),
      record({
        ref_id: 'ISSUE-103',
        body: 'Agreed to adopt the billing ledger service.',
      }),
    ])

    expect(result.decisions).toHaveLength(2)
  })

  it('merges linked records that share a subject token', () => {
    const result = detectDecisions([
      record({
        ref_id: 'ISSUE-104',
        body: 'Agreed to adopt the billing ledger service.',
        metadata: { related: ['ISSUE-105'] },
      }),
      record({
        ref_id: 'ISSUE-105',
        body: 'The billing ledger service will use Postgres.',
      }),
    ])

    expect(result.decisions).toHaveLength(1)
    expect(result.decisions[0].sources.map((source) => source.ref_id)).toEqual([
      'ISSUE-104',
      'ISSUE-105',
    ])
    expect(result.decisions[0].strength).toBe('strong')
  })

  it('marks weak signals and keeps a stable fingerprint when a later record joins', () => {
    const base = [
      record({
        ref_id: 'MEETING-010',
        type: 'meeting',
        body: 'Team discussion: move to Postgres for search.',
        occurred_at: '2026-02-01',
      }),
    ]

    const first = detectDecisions(base).decisions[0]
    expect(first.strength).toBe('weak')

    const joined = detectDecisions([
      ...base,
      record({
        ref_id: 'TASK-010',
        body: 'Moved to Postgres for search.',
        occurred_at: '2026-02-02',
        metadata: { related: ['MEETING-010'] },
      }),
    ]).decisions[0]

    expect(joined.fingerprint).toBe(first.fingerprint)
    expect(joined.sources).toHaveLength(2)
    expect(joined.strength).toBe('weak')
  })

  it('reports no code for a lone closed decision', () => {
    const result = detectDecisions([
      record({
        ref_id: 'ISSUE-106',
        status: 'closed',
        body: 'Agreed to adopt the billing ledger service.',
      }),
    ])

    expect(result.decisions[0].implementation).toBe('none')
    expect(result.decisions[0].implementation_records).toEqual([])
  })

  it('reports work in progress when only open tracking exists', () => {
    const result = detectDecisions([
      record({
        ref_id: 'ISSUE-107',
        body: 'Agreed to adopt the billing ledger service.',
        metadata: { related: ['TASK-107'] },
      }),
      record({
        ref_id: 'TASK-107',
        type: 'task',
        status: 'open',
        body: 'Wire the billing ledger service into checkout.',
      }),
    ])

    expect(result.decisions[0].implementation).toBe('in_progress')
    expect(result.decisions[0].implementation_records[0].label).toBe('Work in progress')
  })

  it('never claims deployment even when records mention one', () => {
    const result = detectDecisions([
      record({
        ref_id: 'ISSUE-108',
        body: 'Agreed to adopt the billing ledger service.',
        metadata: { related: ['COMMIT-108'] },
      }),
      record({
        ref_id: 'COMMIT-108',
        type: 'commit',
        body: 'Billing ledger service deployed to production.',
      }),
    ])

    expect(result.decisions[0].implementation).toBe('code_recorded')
    expect(result.decisions[0].caveat).toBeNull()
  })

  it('is deterministic and handles empty input', () => {
    expect(detectDecisions([])).toEqual({ decisions: [], scanned: 0 })

    const a = detectDecisions(demoRecords())
    const b = detectDecisions(demoRecords())
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
  })
})
