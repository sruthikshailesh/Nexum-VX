import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { runRules } from '../../../shared/engine/index.ts'
import type { EngineRecord } from '../../../shared/engine/types.ts'
import { parseText, type ParseResult } from '@/lib/ingest'
import { countLinks } from '@/lib/links'

const DIR = 'sample-data/parser-tests'

const BANANA_MESSAGE =
  "Row 3 (BAD-101): unknown type 'banana'. Allowed: document, meeting, issue, task, pr, commit"

function fixture(path: string): string {
  return readFileSync(resolve(process.cwd(), DIR, path), 'utf8')
}

function parseFixture(path: string): ParseResult {
  return parseText(fixture(path), path.split('/').pop() ?? path)
}

function json(rows: Record<string, unknown>[]): ParseResult {
  return parseText(JSON.stringify(rows), 'rows.json')
}

const REF_ALIASES = [
  'ref_id',
  'external_id',
  'externalId',
  'External ID',
  'id',
  'key',
  'identifier',
  'number',
  'ref',
]
const BODY_ALIASES = ['body', 'content', 'description', 'message', 'text']
const REFERENCE_ALIASES = ['references', 'related', 'refs', 'linked', 'links']
const BLOCKED_ALIASES = [
  'blocked_by',
  'blockedBy',
  'blocks_on',
  'depends_on',
  'Blocks On',
  'Depends On',
]
const OWNER_ALIASES = ['owner', 'author', 'assignee']
const DATE_ALIASES = ['date', 'created_at', 'merged_at', 'committed_at', 'occurred_at']

describe('field aliases', () => {
  it.each(REF_ALIASES)('resolves %s as the ref ID', (alias) => {
    const result = json([{ [alias]: 'issue_100', title: 'Retries', type: 'issue' }])

    expect(result.errors).toEqual([])
    expect(result.records[0].ref_id).toBe('ISSUE-100')
  })

  it.each(BODY_ALIASES)('resolves %s as the body', (alias) => {
    const result = json([{ id: 'DOC-100', title: 'Doc', [alias]: 'Body text' }])

    expect(result.records[0].body).toBe('Body text')
  })

  it.each(REFERENCE_ALIASES)('resolves %s arrays into metadata.related', (alias) => {
    const result = json([{ id: 'TASK-001', title: 'Task', [alias]: ['DOC-100', 'pr_5'] }])

    expect(result.records[0].metadata.related).toEqual(['DOC-100', 'PR-005'])
    expect(result.records[0].metadata.blocked_by).toEqual([])
  })

  it.each(REFERENCE_ALIASES)('resolves %s strings split on any separator', (alias) => {
    const result = json([{ id: 'TASK-001', title: 'Task', [alias]: 'DOC-100; pr_5, issue-7' }])

    expect(result.records[0].metadata.related).toEqual(['DOC-100', 'PR-005', 'ISSUE-007'])
  })

  it.each(BLOCKED_ALIASES)('resolves %s into metadata.related and blocked_by', (alias) => {
    const result = json([{ id: 'TASK-001', title: 'Task', [alias]: 'TASK-002' }])

    expect(result.records[0].metadata.blocked_by).toEqual(['TASK-002'])
    expect(result.records[0].metadata.related).toEqual(['TASK-002'])
  })

  it.each(OWNER_ALIASES)('resolves %s as the owner', (alias) => {
    const result = json([{ id: 'TASK-001', title: 'Task', [alias]: 'Bob' }])

    expect(result.records[0].owner).toBe('Bob')
  })

  it.each(DATE_ALIASES)('resolves %s as the date', (alias) => {
    const result = json([{ id: 'TASK-001', title: 'Task', [alias]: '2026-05-03' }])

    expect(result.records[0].occurred_at).toBe('2026-05-03T00:00:00.000Z')
  })

  it('reads the aliased CSV headers', () => {
    const result = parseFixture('test.csv')
    const issue = result.records.find((record) => record.ref_id === 'ISSUE-100')
    const task = result.records.find((record) => record.ref_id === 'TASK-100')

    expect(result.errors).toHaveLength(1)
    expect(issue).toMatchObject({
      type: 'issue',
      title: 'Refund retries double charge',
      status: 'open',
      owner: 'Carol',
    })
    expect(issue?.body).toContain('double-charge')
    expect(issue?.occurred_at).toBe('2026-05-01T00:00:00.000Z')
    expect(issue?.metadata.related).toEqual(['TASK-100'])

    // "Depends On" is the blocked_by alias; empty for an unblocked task.
    expect(task?.metadata.blocked_by).toEqual([])
    expect(task?.metadata.related).toEqual(['ISSUE-100'])
  })
})

describe('markdown front matter', () => {
  it('turns a front matter block into a record and uses the rest as the body', () => {
    const result = parseFixture('test.md')

    expect(result.errors).toEqual([])
    expect(result.records).toHaveLength(1)

    const [meeting] = result.records

    expect(meeting.ref_id).toBe('MEETING-100')
    expect(meeting.type).toBe('meeting')
    expect(meeting.title).toBe('Refund retry review')
    expect(meeting.owner).toBe('Alice')
    expect(meeting.status).toBe('held')
    expect(meeting.occurred_at).toBe('2026-05-02T00:00:00.000Z')
    expect(meeting.metadata.related).toEqual(['DOC-100', 'ISSUE-100'])
    expect(meeting.body).toContain('idempotency keys')
    expect(meeting.body).not.toContain('external_id')
  })

  it('keeps the "## REF-ID: Title" heading mode working', () => {
    const result = parseText('## DOC-010: Heading mode\n\nOwner: Meera\n\nBody text.\n', 'docs.md')

    expect(result.records).toHaveLength(1)
    expect(result.records[0].ref_id).toBe('DOC-010')
    expect(result.records[0].owner).toBe('Meera')
    expect(result.records[0].body).toBe('Body text.')
  })

  it('falls back to one derived record with a warning when a file has neither', () => {
    const result = parseText('Plain notes without refs.\n', 'release-notes.md')

    expect(result.records).toHaveLength(1)
    expect(result.records[0].ref_id).toBe('RELEASE-NOTES')
    expect(result.warnings[0]).toMatch(/no record headings/)
  })
})

describe('row-level validation', () => {
  it('rejects the banana row in CSV and keeps the other rows', () => {
    const result = parseFixture('test.csv')

    expect(result.errors).toEqual([BANANA_MESSAGE])
    expect(result.skipped).toBe(1)
    expect(result.records.map((record) => record.ref_id)).toEqual([
      'DOC-100',
      'ISSUE-100',
      'TASK-100',
      'TASK-101',
    ])
  })

  it('rejects the banana row in JSON with the same message', () => {
    const result = parseFixture('test.json')

    expect(result.errors).toEqual([BANANA_MESSAGE])
    expect(result.skipped).toBe(1)
    expect(result.records.map((record) => record.ref_id)).not.toContain('BAD-101')
  })

  it('allows a row with no body and derives a ref with a warning', () => {
    const result = json([{ type: 'task', title: 'No body here' }])

    expect(result.errors).toEqual([])
    expect(result.records[0].body).toBeNull()
    expect(result.records[0].ref_id).toBe('TASK-001')
    expect(result.warnings[0]).toMatch(/no ref ID/)
  })
})

describe('the corrected parser fixtures', () => {
  it('records the agreed owners and the blocked_by link', () => {
    const result = parseFixture('corrected/test.csv')
    const issue = result.records.find((record) => record.ref_id === 'ISSUE-100')
    const task = result.records.find((record) => record.ref_id === 'TASK-100')

    expect(issue?.owner).toBe('Alice')
    expect(task?.owner).toBe('Bob')
    expect(task?.metadata.blocked_by).toEqual(['TASK-101'])
    expect(task?.metadata.related).toEqual(['ISSUE-100', 'TASK-101'])
  })

  it('parses the corrected JSON fixture to the same links', () => {
    const result = parseFixture('corrected/test.json')
    const task = result.records.find((record) => record.ref_id === 'TASK-100')

    expect(result.errors).toEqual([BANANA_MESSAGE])
    expect(task?.owner).toBe('Bob')
    expect(task?.metadata.blocked_by).toEqual(['TASK-101'])
  })

  it('produces exactly 2 findings through the engine', () => {
    const records = [
      ...parseFixture('corrected/test.csv').records,
      ...parseFixture('corrected/test.md').records,
    ]

    expect(records).toHaveLength(5)
    expect(countLinks(records)).toBe(4)

    const result = runRules(records as EngineRecord[])

    expect(result.findings).toHaveLength(2)
    expect(
      result.findings.map((finding) => `${finding.rule_id}:${finding.state}`).sort(),
    ).toEqual(['blocked_dependency:partial', 'owner_mismatch:conflicting'])
  })
})
