import * as Papa from 'papaparse'
import { mapRawRecord } from '@/lib/ingest/normalise'
import type { NormalisedRecord, ParseResult } from '@/lib/ingest/types'

export interface CsvPreview {
  headers: string[]
  rows: string[][]
  total: number
}

/** Header plus raw rows for the CSV preview table (independent of record mapping). */
export function readCsvPreview(text: string): CsvPreview {
  const result = Papa.parse<string[]>(text, { skipEmptyLines: 'greedy' })
  const [first, ...rest] = result.data
  const headers = (first ?? []).map((cell) => String(cell).trim())
  const rows = rest.filter((row) => row.some((cell) => String(cell).trim() !== ''))

  return { headers, rows, total: rows.length }
}

/** CSV files use a header row; headers are matched case-insensitively. */
export function parseCsv(text: string, fileName: string): ParseResult {
  const result = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (header) => header.trim().toLowerCase(),
  })

  const warnings = result.errors.slice(0, 5).map((error) => {
    const row = typeof error.row === 'number' ? `row ${error.row + 1}` : 'unknown row'
    return `${fileName}: ${row}: ${error.message}`
  })

  const records: NormalisedRecord[] = []
  const errors: string[] = []
  const seen = new Set<string>()
  let skipped = 0

  result.data.forEach((row, index) => {
    const values = Object.values(row)

    if (!values.some((value) => typeof value === 'string' && value.trim() !== '')) {
      return
    }

    const outcome = mapRawRecord(row as Record<string, unknown>, { fileName, index, warnings })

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
