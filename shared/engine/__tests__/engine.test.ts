import { describe, it, expect } from 'vitest'
import { runRules } from '../index.ts'
import { SHOPSPHERE_SEED } from '../../../src/data/shopsphereSeed.ts'
import { toRecordInsert } from '../../../src/lib/demo/mapSeed.ts'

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

const records = SHOPSPHERE_SEED.map(toEngine)

describe('engine demo', () => {
  it('produces exactly 6 expected findings', () => {
    const res = runRules(records)
    expect(res.findings.length).toBe(6)
    const expected = [
      'outdated_doc|DOC-001|elasticsearch',
      'owner_mismatch|ISSUE-007,TASK-007|',
      'blocked_dependency|TASK-009,TASK-010|',
      'incomplete_work|ISSUE-009,PR-008|',
      'missing_rationale|PR-008|payment,validation',
      'verified_resolution|ISSUE-005,PR-005|',
    ]
    const actual = res.findings.map((f) => f.fingerprint)
    expect(actual.sort()).toEqual(expected.sort())
    const stateMap = new Map(res.findings.map((f) => [f.fingerprint, f.state]))
    expect(stateMap.get('outdated_doc|DOC-001|elasticsearch')).toBe('conflicting')
    expect(stateMap.get('blocked_dependency|TASK-009,TASK-010|')).toBe('partial')
    expect(stateMap.get('incomplete_work|ISSUE-009,PR-008|')).toBe('partial')
    expect(stateMap.get('missing_rationale|PR-008|payment,validation')).toBe('unknown')
  })

  it('deployment caveat on R1 and R6', () => {
    const res = runRules(records)
    const r1 = res.findings.find((f) => f.fingerprint === 'outdated_doc|DOC-001|elasticsearch')!
    expect(r1.caveats).toContain('Deployment: not evidenced in these records, so not claimed.')
    const r6 = res.findings.find((f) => f.fingerprint === 'verified_resolution|ISSUE-005,PR-005|')!
    expect(r6.caveats).toContain('Deployment: not evidenced in these records, so not claimed.')
  })

  it('ISSUE-009 open question and no idempotency claim', () => {
    const res = runRules(records)
    const f = res.findings.find((f) => f.fingerprint === 'incomplete_work|ISSUE-009,PR-008|')!
    expect(f.open_questions).toContain('Is the work in Stripe webhook handling complete?')
    expect(f.summary.toLowerCase()).not.toContain('idempotency')
    expect(JSON.stringify(f).toLowerCase()).not.toContain('idempotency is implemented')
  })

  it('determinism', () => {
    const a = JSON.stringify(runRules(records))
    const b = JSON.stringify(runRules(records))
    expect(a).toBe(b)
  })
})
