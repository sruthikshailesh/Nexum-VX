import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseCsv, readCsvPreview } from '@/lib/ingest/csv'

function sample(name: string): string {
  return readFileSync(resolve(process.cwd(), 'sample-data/shopsphere', name), 'utf8')
}

describe('parseCsv', () => {
  it('maps issue rows and preserves quoted bodies', () => {
    const result = parseCsv(sample('issues.csv'), 'issues.csv')

    expect(result.errors).toEqual([])
    expect(result.records).toHaveLength(3)
    expect(result.records.every((record) => record.type === 'issue')).toBe(true)

    const rounding = result.records.find((record) => record.ref_id === 'ISSUE-007')

    expect(rounding?.title).toBe('Order confirmation emails')
    expect(rounding?.status).toBe('open')
    expect(rounding?.owner).toBe('Rohan')
    expect(rounding?.occurred_at).toBe('2026-03-25T00:00:00.000Z')
    expect(rounding?.body).toContain('confirmation emails')
  })

  it('turns the blocked_by column into a metadata array', () => {
    const result = parseCsv(sample('tasks.csv'), 'tasks.csv')

    expect(result.records).toHaveLength(3)

    const blocked = result.records.find((record) => record.ref_id === 'TASK-009')

    expect(blocked?.type).toBe('task')
    expect(blocked?.status).toBe('blocked')
    expect(blocked?.owner).toBe('Kavya')
    expect(blocked?.metadata.blocked_by).toEqual(['TASK-010'])
    expect(blocked?.metadata.related).toContain('TASK-010')
    expect(
      result.records.find((record) => record.ref_id === 'TASK-010')?.metadata.blocked_by,
    ).toEqual([])
  })

  it('keeps unmapped columns in metadata', () => {
    const result = parseCsv('ref_id,title,estimate\nISSUE-001,Test,3\n', 'issues.csv')

    expect(result.records[0].metadata.estimate).toBe('3')
  })

  it('skips empty lines and warns rather than throwing on malformed rows', () => {
    const result = parseCsv('ref_id,title\n\nISSUE-001,Test\n\n', 'issues.csv')

    expect(result.records).toHaveLength(1)
    expect(result.errors).toEqual([])
  })
})

describe('readCsvPreview', () => {
  it('returns headers, rows and the total', () => {
    const preview = readCsvPreview(sample('issues.csv'))

    expect(preview.headers).toEqual([
      'ref_id',
      'title',
      'body',
      'status',
      'owner',
      'date',
      'references',
      'blocked_by',
    ])
    expect(preview.total).toBe(3)
    expect(preview.rows[0][0]).toBe('ISSUE-005')
  })
})
