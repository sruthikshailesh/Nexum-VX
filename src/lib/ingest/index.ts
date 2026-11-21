import { parseCsv } from '@/lib/ingest/csv'
import { parseJson } from '@/lib/ingest/json'
import { parseMarkdown } from '@/lib/ingest/markdown'
import { extensionOf } from '@/lib/ingest/normalise'
import { ACCEPTED_EXTENSIONS, MAX_FILE_BYTES, type ParseResult } from '@/lib/ingest/types'

export * from '@/lib/ingest/types'
export { readCsvPreview, type CsvPreview } from '@/lib/ingest/csv'
export { describeJsonError } from '@/lib/ingest/json'

const MAX_LABEL = '2 MB'

export function parseText(text: string, fileName: string): ParseResult {
  const extension = extensionOf(fileName)
  const result =
    extension === '.md' || extension === '.markdown'
      ? parseMarkdown(text, fileName)
      : extension === '.json'
        ? parseJson(text, fileName)
        : extension === '.csv'
          ? parseCsv(text, fileName)
          : {
              records: [],
              warnings: [],
              errors: [
                `Unsupported file type "${extension || 'unknown'}". Use .md, .markdown, .json or .csv.`,
              ],
            }

  if (result.errors.length === 0 && result.records.length === 0) {
    result.errors.push('No records were detected in this file.')
  }

  return result
}

/**
 * Validates and parses one file. Pass `cachedText` when the caller already read
 * the file, so the browser only reads it once for both parsing and preview.
 * Never throws: every failure is reported in `errors`.
 */
export async function parseFile(file: File, cachedText?: string): Promise<ParseResult> {
  const fileName = file.name || 'file'

  if (
    !ACCEPTED_EXTENSIONS.includes(extensionOf(fileName) as (typeof ACCEPTED_EXTENSIONS)[number])
  ) {
    return {
      records: [],
      warnings: [],
      errors: [`${fileName}: unsupported file type. Use .md, .markdown, .json or .csv.`],
    }
  }

  if (file.size > MAX_FILE_BYTES) {
    return {
      records: [],
      warnings: [],
      errors: [`${fileName}: larger than ${MAX_LABEL}. Split it into smaller files.`],
    }
  }

  let text = cachedText

  if (text === undefined) {
    try {
      text = await file.text()
    } catch {
      return {
        records: [],
        warnings: [],
        errors: [`${fileName}: the file could not be read.`],
      }
    }
  }

  if (text.trim() === '') {
    return { records: [], warnings: [], errors: [`${fileName}: the file is empty.`] }
  }

  if (text.length > MAX_FILE_BYTES) {
    return {
      records: [],
      warnings: [],
      errors: [`${fileName}: larger than ${MAX_LABEL}. Split it into smaller files.`],
    }
  }

  try {
    return parseText(text, fileName)
  } catch {
    return {
      records: [],
      warnings: [],
      errors: [`${fileName}: the file could not be parsed.`],
    }
  }
}
