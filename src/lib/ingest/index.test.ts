import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { MAX_FILE_BYTES, parseFile, parseText } from '@/lib/ingest'

function sample(name: string): string {
  return readFileSync(resolve(process.cwd(), 'sample-data/shopsphere', name), 'utf8')
}

describe('parseFile', () => {
  it('parses a supported file without reading it twice', async () => {
    const result = await parseFile(new File([sample('prs.json')], 'prs.json'), sample('prs.json'))

    expect(result.errors).toEqual([])
    expect(result.records).toHaveLength(2)
  })

  it('rejects unsupported extensions with a per-file error', async () => {
    const result = await parseFile(new File(['hello'], 'notes.txt'))

    expect(result.records).toEqual([])
    expect(result.errors[0]).toMatch(/unsupported file type/i)
  })

  it('rejects files over 2 MB', async () => {
    const oversized = 'x'.repeat(MAX_FILE_BYTES + 1)
    const result = await parseFile(new File([oversized], 'big.md'))

    expect(result.records).toEqual([])
    expect(result.errors[0]).toMatch(/larger than 2 MB/)
  })

  it('reports empty files', async () => {
    const result = await parseFile(new File(['   \n'], 'empty.csv'))

    expect(result.errors[0]).toMatch(/empty/)
  })

  it('rejects binary content even with an accepted extension', async () => {
    const result = await parseFile(new File(['ref_id\u0000title\n'], 'records.csv'))

    expect(result.records).toEqual([])
    expect(result.errors[0]).toMatch(/binary/)
  })
})

describe('parseText', () => {
  it('falls back to the file name for types and synthesises missing refs', () => {
    const result = parseText('title,owner\nNo ref here,Karthik\n', 'backlog.csv')

    expect(result.records).toHaveLength(1)
    expect(result.records[0].ref_id).toBe('TASK-001')
    expect(result.records[0].type).toBe('task')
    expect(result.warnings[0]).toMatch(/no ref ID/)
  })

  it('rejects unknown extensions', () => {
    const result = parseText('body', 'notes.txt')

    expect(result.errors[0]).toMatch(/Unsupported file type/)
  })

  it('reports files that parse to zero records', () => {
    const result = parseText('[]', 'records.json')

    expect(result.errors[0]).toMatch(/No records were detected/)
  })
})
