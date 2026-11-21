import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseJson } from '@/lib/ingest/json'

function sample(name: string): string {
  return readFileSync(resolve(process.cwd(), 'sample-data/shopsphere', name), 'utf8')
}

describe('parseJson', () => {
  it('maps pull requests, including related refs', () => {
    const result = parseJson(sample('prs.json'), 'prs.json')

    expect(result.errors).toEqual([])
    expect(result.records).toHaveLength(4)

    const removal = result.records.find((record) => record.ref_id === 'PR-005')

    expect(removal?.type).toBe('pr')
    expect(removal?.title).toBe('Remove Elasticsearch')
    expect(removal?.status).toBe('merged')
    expect(removal?.owner).toBe('Asha')
    expect(removal?.occurred_at).toBe('2026-03-11T00:00:00.000Z')
    expect(removal?.metadata.related).toContain('ISSUE-005')
    expect(removal?.metadata.related).toContain('COMMIT-005')

    const wip = result.records.find((record) => record.ref_id === 'PR-008')

    expect(wip?.status).toBe('open')
    expect(wip?.body).toContain('updates payment validation')
  })

  it('uses commit messages for both title and body', () => {
    const result = parseJson(sample('commits.json'), 'commits.json')

    expect(result.records).toHaveLength(4)

    const commit = result.records.find((record) => record.ref_id === 'COMMIT-005')

    expect(commit?.type).toBe('commit')
    expect(commit?.title).toBe('Remove Elasticsearch client and index jobs')
    expect(commit?.body).toBe('Remove Elasticsearch client and index jobs')
    expect(commit?.occurred_at).toBe('2026-03-14T00:00:00.000Z')
    expect(commit?.owner).toBe('Asha')
  })

  it('accepts an object with a records array and normalises refs', () => {
    const result = parseJson(
      JSON.stringify({
        records: [{ id: 'pr_5', name: 'Slim PR', state: 'merged', extra: { note: 'kept' } }],
      }),
      'export.json',
    )

    expect(result.errors).toEqual([])
    expect(result.records[0].ref_id).toBe('PR-005')
    expect(result.records[0].type).toBe('pr')
    expect(result.records[0].title).toBe('Slim PR')
    expect(result.records[0].status).toBe('merged')
    expect(result.records[0].metadata.extra).toEqual({ note: 'kept' })
  })

  it('reports invalid JSON with its position and no throw', () => {
    const result = parseJson('{"records": [}', 'broken.json')

    expect(result.records).toEqual([])
    expect(result.errors).toHaveLength(1)
    expect(result.errors[0]).toMatch(/position \d+/)
  })

  it('rejects JSON without a records array', () => {
    const result = parseJson('{"meta": {"count": 1}}', 'other.json')

    expect(result.records).toEqual([])
    expect(result.errors[0]).toMatch(/Expected a JSON array/)
  })
})
