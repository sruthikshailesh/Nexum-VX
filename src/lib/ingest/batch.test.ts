import { describe, expect, it } from 'vitest'
import { flagDuplicateRefs, parseText, type ParseResult } from '@/lib/ingest'

function parsed(fileName: string, text: string): ParseResult {
  return parseText(text, fileName)
}

describe('flagDuplicateRefs', () => {
  it('warns on the later file and names both files', () => {
    const issues = {
      fileName: 'issues.csv',
      parse: parsed('issues.csv', 'ref_id,title\nISSUE-001,First\n'),
    }
    const docs = {
      fileName: 'docs.md',
      parse: parsed('docs.md', '## ISSUE-001: Second\n\nBody.\n'),
    }

    flagDuplicateRefs([issues, docs])

    expect(issues.parse.warnings).toEqual([])
    expect(docs.parse.warnings).toHaveLength(1)
    expect(docs.parse.warnings[0]).toContain('ISSUE-001')
    expect(docs.parse.warnings[0]).toContain('issues.csv')
    expect(docs.parse.warnings[0]).toContain('docs.md')
    expect(docs.parse.warnings[0]).toMatch(/wins/)
  })

  it('does not flag repeated refs inside one file (the parsers already do)', () => {
    const single = {
      fileName: 'tasks.csv',
      parse: parsed('tasks.csv', 'ref_id,title\nTASK-001,One\nTASK-001,Two\n'),
    }

    flagDuplicateRefs([single])

    expect(single.parse.warnings.every((warning) => !warning.includes('also appears in'))).toBe(true)
  })

  it('keeps every record so import order decides the winner', () => {
    const first = { fileName: 'a.json', parse: parsed('a.json', '[{"id":"PR-001","title":"A"}]') }
    const second = { fileName: 'b.json', parse: parsed('b.json', '[{"id":"PR-001","title":"B"}]') }

    flagDuplicateRefs([first, second])

    expect(first.parse.records).toHaveLength(1)
    expect(second.parse.records).toHaveLength(1)
    expect(second.parse.records[0].title).toBe('B')
  })
})
