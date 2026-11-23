import { mapRawRecord } from '@/lib/ingest/normalise'
import type { NormalisedRecord, ParseResult } from '@/lib/ingest/types'

const ARRAY_KEYS = [
  'records',
  'items',
  'prs',
  'commits',
  'issues',
  'tasks',
  'pullRequests',
  'pull_requests',
]

function extractItems(value: unknown): unknown[] | null {
  if (Array.isArray(value)) {
    return value
  }

  if (value !== null && typeof value === 'object') {
    for (const key of ARRAY_KEYS) {
      const candidate = (value as Record<string, unknown>)[key]

      if (Array.isArray(candidate)) {
        return candidate
      }
    }
  }

  return null
}

function locateError(message: string, text: string): number | null {
  const explicit = /position (\d+)/i.exec(message)

  if (explicit) {
    return Number(explicit[1])
  }

  const token = /Unexpected token '(.+?)'|Unexpected character '(.+?)'/.exec(message)

  if (token) {
    const needle = token[1] ?? token[2]
    const index = text.indexOf(needle)

    if (index !== -1) {
      return index
    }
  }

  if (/unexpected end of json input|end of data/i.test(message)) {
    return text.length
  }

  return null
}

/** Readable JSON syntax error, including a line/column and position when known. */
export function describeJsonError(error: unknown, text = ''): string {
  const message = error instanceof Error ? error.message : 'Invalid JSON.'

  if (/position \d+/i.test(message)) {
    return `Invalid JSON: ${message}`
  }

  const position = locateError(message, text)

  if (position === null) {
    return `Invalid JSON: ${message}`
  }

  const before = text.slice(0, position)
  const line = before.split('\n').length
  const column = position - before.lastIndexOf('\n')

  return `Invalid JSON at line ${line}, column ${column} (position ${position}): ${message}`
}

/** Accepts an array of objects, or an object with a known array property. */
export function parseJson(text: string, fileName: string): ParseResult {
  let parsed: unknown

  try {
    parsed = JSON.parse(text)
  } catch (error) {
    return { records: [], warnings: [], errors: [describeJsonError(error, text)], skipped: 0 }
  }

  const items = extractItems(parsed)

  if (!items) {
    return {
      records: [],
      warnings: [],
      errors: [
        'Expected a JSON array of records, or an object with a "records", "items", "prs", "commits", "issues" or "tasks" array.',
      ],
      skipped: 0,
    }
  }

  const warnings: string[] = []
  const records: NormalisedRecord[] = []
  const errors: string[] = []
  const seen = new Set<string>()
  let skipped = 0

  items.forEach((item, index) => {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      warnings.push(`${fileName}: item ${index + 1} is not an object; skipped.`)
      skipped += 1
      return
    }

    const outcome = mapRawRecord(item as Record<string, unknown>, { fileName, index, warnings })

    if ('error' in outcome) {
      errors.push(outcome.error)
      skipped += 1
      return
    }

    const record = outcome.record

    if (seen.has(record.ref_id)) {
      warnings.push(`${fileName}: duplicate ${record.ref_id} skipped.`)
      skipped += 1
      return
    }

    seen.add(record.ref_id)
    records.push(record)
  })

  return { records, warnings, errors, skipped }
}
