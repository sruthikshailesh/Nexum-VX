import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { runRules } from '../../../shared/engine/index.ts'
import type { EngineRecord } from '../../../shared/engine/types.ts'
import { SHOPSPHERE_SEED } from '@/data/shopsphereSeed'
import { parseText } from '@/lib/ingest'

const SAMPLE_FILES = [
  'architecture.md',
  'meetings.md',
  'issues.csv',
  'tasks.csv',
  'prs.json',
  'commits.json',
]

function sample(name: string): string {
  return readFileSync(resolve(process.cwd(), 'sample-data/shopsphere', name), 'utf8')
}

describe('uploading the six sample files', () => {
  const records = SAMPLE_FILES.flatMap((file) => parseText(sample(file), file).records)
  const engineRecords: EngineRecord[] = records.map((record) => ({ ...record }))
  const result = runRules(engineRecords)

  it('parses 11 records across the six files', () => {
    expect(records).toHaveLength(11)
    expect(new Set(records.map((record) => record.ref_id)).size).toBe(11)
  })

  it('carries the same relations as the demo seed', () => {
    expect(records).toHaveLength(SHOPSPHERE_SEED.length)

    for (const seed of SHOPSPHERE_SEED) {
      const record = records.find((item) => item.ref_id === seed.ref_id)

      expect(record, `${seed.ref_id} is missing from the sample files`).toBeDefined()

      const blockedBy = new Set(record?.metadata.blocked_by ?? [])
      const related = (record?.metadata.related ?? []).filter((ref) => !blockedBy.has(ref))

      expect([...related].sort(), `${seed.ref_id} references`).toEqual(
        [...(seed.references ?? [])].sort(),
      )
      expect([...blockedBy].sort(), `${seed.ref_id} blocked_by`).toEqual(
        [...(seed.blocked_by ?? [])].sort(),
      )
    }
  })

  it('produces the same six findings as the demo project', () => {
    const expected = JSON.parse(sample('expected-findings.json')) as Array<{
      fingerprint: string
      state: string
    }>

    const byFingerprint = (a: { fingerprint: string }, b: { fingerprint: string }) =>
      a.fingerprint.localeCompare(b.fingerprint)

    const actual = result.findings
      .map((finding) => ({ fingerprint: finding.fingerprint, state: finding.state }))
      .sort(byFingerprint)

    expect(actual).toEqual([...expected].sort(byFingerprint))
  })

  it('orders findings conflicting, unknown, partial, verified', () => {
    expect(result.findings.map((finding) => finding.state)).toEqual([
      'conflicting',
      'conflicting',
      'unknown',
      'partial',
      'partial',
      'verified',
    ])
  })
})
