import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseMarkdown } from '@/lib/ingest/markdown'

function sample(name: string): string {
  return readFileSync(resolve(process.cwd(), 'sample-data/shopsphere', name), 'utf8')
}

describe('parseMarkdown', () => {
  it('splits ref headings into records with key lines', () => {
    const result = parseMarkdown(sample('architecture.md'), 'architecture.md')

    expect(result.errors).toEqual([])
    expect(result.records).toHaveLength(2)
    expect(result.records.map((record) => record.ref_id)).toEqual(['ARCH-001', 'ARCH-002'])

    const [architecture] = result.records

    expect(architecture.type).toBe('document')
    expect(architecture.title).toBe('System Architecture')
    expect(architecture.status).toBe('published')
    expect(architecture.owner).toBe('Asha')
    expect(architecture.occurred_at).toBe('2026-01-10T00:00:00.000Z')
    expect(architecture.body).toContain('Elasticsearch is part of the architecture')
    expect(architecture.body).not.toContain('Status:')
    expect(architecture.metadata.related).toContain('ARCH-002')
    expect(result.warnings).toEqual([])
  })

  it('keeps refs from meeting bodies as related records', () => {
    const result = parseMarkdown(sample('meetings.md'), 'meetings.md')

    expect(result.records).toHaveLength(3)

    const costReview = result.records.find((record) => record.ref_id === 'MEETING-002')

    expect(costReview?.type).toBe('meeting')
    expect(costReview?.metadata.related).toContain('ISSUE-005')
  })

  it('treats a file without ref headings as one derived record', () => {
    const result = parseMarkdown('# Notes\n\nNo refs in here.\n', 'release-notes.md')

    expect(result.errors).toEqual([])
    expect(result.records).toHaveLength(1)
    expect(result.records[0].ref_id).toBe('RELEASE-NOTES')
    expect(result.records[0].type).toBe('document')
    expect(result.records[0].body).toContain('No refs in here.')
    expect(result.warnings[0]).toMatch(/no record headings/)
  })

  it('warns and keeps null when a date cannot be parsed', () => {
    const result = parseMarkdown(
      '## DOC-010: Bad date\n\nStatus: draft\nDate: not-a-date\n\nBody text.\n',
      'docs.md',
    )

    expect(result.records[0].occurred_at).toBeNull()
    expect(result.warnings).toContain('DOC-010: could not parse date "not-a-date".')
  })
})
