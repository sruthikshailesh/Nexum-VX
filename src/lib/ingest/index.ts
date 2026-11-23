import { parseCsv } from '@/lib/ingest/csv'
import { parseJson } from '@/lib/ingest/json'
import { parseMarkdown } from '@/lib/ingest/markdown'
import { extensionOf } from '@/lib/ingest/normalise'
import { ACCEPTED_EXTENSIONS, MAX_FILE_BYTES, type ParseResult } from '@/lib/ingest/types'

export * from '@/lib/ingest/types'
export { readCsvPreview, type CsvPreview } from '@/lib/ingest/csv'
export { describeJsonError } from '@/lib/ingest/json'

const MAX_LABEL = '2 MB'

export interface ParsedFile {
  fileName: string
  parse: ParseResult
}

/**
 * Flags ref IDs that appear in more than one file of a batch. Importing runs in
 * queue order and upserts on (project_id, ref_id), so the later file wins; the
 * warning names both files so the choice is visible.
 */
export function flagDuplicateRefs(files: ParsedFile[]): void {
  const firstFileByRef = new Map<string, string>()

  for (const file of files) {
    for (const record of file.parse.records) {
      const previous = firstFileByRef.get(record.ref_id)

      if (previous === undefined) {
        firstFileByRef.set(record.ref_id, file.fileName)
        continue
      }

      file.parse.warnings.push(
        `${file.fileName}: ${record.ref_id} also appears in ${previous}; the version from ${file.fileName} wins when both are imported.`,
      )
    }
  }
}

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
              skipped: 0,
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
      skipped: 0,
    }
  }

  if (file.size > MAX_FILE_BYTES) {
    return {
      records: [],
      warnings: [],
      errors: [`${fileName}: larger than ${MAX_LABEL}. Split it into smaller files.`],
      skipped: 0,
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
        skipped: 0,
      }
    }
  }

  if (text.trim() === '') {
    return { records: [], warnings: [], errors: [`${fileName}: the file is empty.`], skipped: 0 }
  }

  // A NUL byte means this is not a text file, whatever its extension says.
  if (text.includes('\u0000')) {
    return {
      records: [],
      warnings: [],
      errors: [`${fileName}: this looks like a binary file, not Markdown, JSON or CSV.`],
      skipped: 0,
    }
  }

  if (text.length > MAX_FILE_BYTES) {
    return {
      records: [],
      warnings: [],
      errors: [`${fileName}: larger than ${MAX_LABEL}. Split it into smaller files.`],
      skipped: 0,
    }
  }

  try {
    return parseText(text, fileName)
  } catch {
    return {
      records: [],
      warnings: [],
      errors: [`${fileName}: the file could not be parsed.`],
      skipped: 0,
    }
  }
}
