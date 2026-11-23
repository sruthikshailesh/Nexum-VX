import { findRefs, normaliseRef, refType } from '@/lib/refs'
import {
  deriveRefFromFileName,
  mapRawRecord,
  parseDateValue,
  readRefList,
  titleFromFileName,
  typeFromFileName,
} from '@/lib/ingest/normalise'
import type { NormalisedMetadata, NormalisedRecord, ParseResult } from '@/lib/ingest/types'

const HEADING =
  /^#{1,6}\s+((?:ARCH|DOC|MEETING|ISSUE|TASK|PR|COMMIT)[-_]\d+)\s*(?:[:\-–—]\s*(.*))?$/i

const KEY_LINE =
  /^\s*(?:\*\*)?(status|owner|date|blocked by|blocked_by|related|references|refs)(?:\*\*)?\s*:\s*(?:\*\*)?(.+?)(?:\*\*)?\s*$/i

const FENCE = /^-{3,}\s*$/
const FENCE_END = /^(?:-{3,}|\.{3})\s*$/
const LIST_ITEM = /^\s*-\s+(.*)$/
const KEY_VALUE = /^\s*([A-Za-z0-9_\- ]+?)\s*:\s*(.*)$/

interface MarkdownSection {
  refId: string
  headingTitle: string
  lines: string[]
}

interface SectionFields {
  status: string | null
  owner: string | null
  date: string | null
  related: string[]
  blockedBy: string[]
  bodyLines: string[]
}

export interface FrontMatter {
  /** Raw `key: value` pairs; keys keep the file's spelling and are matched by alias. */
  fields: Record<string, string | string[]>
  /** Everything after the closing fence. */
  body: string
}

function stripQuotes(value: string): string {
  const trimmed = value.trim()

  if (trimmed.length >= 2) {
    const first = trimmed[0]
    const last = trimmed[trimmed.length - 1]

    if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
      return trimmed.slice(1, -1).trim()
    }
  }

  return trimmed
}

/**
 * Reads a leading `---` front matter block: simple `key: value` lines, with
 * `- item` continuation lines or `[a, b]` inline lists for references.
 */
export function readFrontMatter(text: string): FrontMatter | null {
  const lines = text.split(/\r?\n/)
  let start = 0

  while (start < lines.length && lines[start].trim() === '') {
    start += 1
  }

  if (!FENCE.test((lines[start] ?? '').trim())) {
    return null
  }

  let end = -1

  for (let index = start + 1; index < lines.length; index += 1) {
    if (FENCE_END.test(lines[index].trim())) {
      end = index
      break
    }
  }

  if (end === -1) {
    return null
  }

  const fields: Record<string, string | string[]> = {}
  let list: string[] | null = null

  for (let index = start + 1; index < end; index += 1) {
    const line = lines[index]

    if (line.trim() === '') {
      continue
    }

    const item = LIST_ITEM.exec(line)

    if (item && list !== null) {
      const value = stripQuotes(item[1])

      if (value !== '') {
        list.push(value)
      }
      continue
    }

    const pair = KEY_VALUE.exec(line)

    if (!pair) {
      continue
    }

    const key = pair[1].trim()
    const value = stripQuotes(pair[2])
    list = null

    if (value === '') {
      list = []
      fields[key] = list
      continue
    }

    if (value.startsWith('[') && value.endsWith(']')) {
      fields[key] = value
        .slice(1, -1)
        .split(',')
        .map((entry) => stripQuotes(entry))
        .filter((entry) => entry !== '')
      continue
    }

    fields[key] = value
  }

  return { fields, body: lines.slice(end + 1).join('\n') }
}

function splitSections(text: string): { sections: MarkdownSection[]; hasHeadings: boolean } {
  const sections: MarkdownSection[] = []
  let current: MarkdownSection | null = null

  for (const line of text.split(/\r?\n/)) {
    const match = HEADING.exec(line.trim())

    if (match) {
      if (current) {
        sections.push(current)
      }

      current = {
        refId: normaliseRef(match[1]),
        headingTitle: (match[2] ?? '').trim(),
        lines: [],
      }
      continue
    }

    if (current) {
      current.lines.push(line)
    }
  }

  if (current) {
    sections.push(current)
  }

  return { sections, hasHeadings: sections.length > 0 }
}

/** Pulls optional key lines out of the top of a section, before its body starts. */
function extractFields(lines: string[]): SectionFields {
  const fields: SectionFields = {
    status: null,
    owner: null,
    date: null,
    related: [],
    blockedBy: [],
    bodyLines: [],
  }

  let contentStarted = false

  for (const line of lines) {
    if (!contentStarted) {
      const match = KEY_LINE.exec(line)

      if (match) {
        const key = match[1].toLowerCase().replace(/_/g, ' ')
        const value = match[2].trim()

        if (key === 'status') {
          fields.status = value
        } else if (key === 'owner') {
          fields.owner = value
        } else if (key === 'date') {
          fields.date = value
        } else if (
          key === 'related' ||
          key === 'references' ||
          key === 'refs' ||
          key === 'blocked by'
        ) {
          const refs = readRefList(value)

          if (key === 'blocked by') {
            fields.blockedBy.push(...refs)
          } else {
            fields.related.push(...refs)
          }
        }

        continue
      }

      if (line.trim() === '') {
        continue
      }

      contentStarted = true
    }

    fields.bodyLines.push(line)
  }

  return fields
}

function emptyMetadata(): NormalisedMetadata {
  return { related: [], blocked_by: [] }
}

/**
 * Markdown files may start with a `---` front matter block (one record, body is
 * the text after the block), or contain one record per ref-ID heading
 * ("## ARCH-001: Title"). Files with neither become one record whose ref ID is
 * derived from the file name.
 */
export function parseMarkdown(text: string, fileName: string): ParseResult {
  const warnings: string[] = []
  const frontMatter = readFrontMatter(text)

  if (frontMatter) {
    const raw: Record<string, unknown> = { ...frontMatter.fields }
    const hasTitle = Object.keys(raw).some((key) => key.trim().toLowerCase() === 'title')

    if (!hasTitle) {
      raw.title = titleFromFileName(fileName)
    }

    const outcome = mapRawRecord(raw, { fileName, index: 0, warnings })

    if ('error' in outcome) {
      return { records: [], warnings, errors: [outcome.error], skipped: 1 }
    }

    const record = outcome.record
    const body = frontMatter.body.trim()
    record.body = body === '' ? null : body

    const bodyRefs = findRefs(body)

    if (bodyRefs.length > 0) {
      record.metadata.related = [
        ...new Set([...(record.metadata.related ?? []), ...bodyRefs]),
      ].filter((ref) => ref !== record.ref_id)
    }

    return { records: [record], warnings, errors: [], skipped: 0 }
  }

  const { sections, hasHeadings } = splitSections(text)

  if (!hasHeadings) {
    const body = text.trim()
    const refId = deriveRefFromFileName(fileName)
    const type = typeFromFileName(fileName)

    warnings.push(`${fileName}: no record headings found; treated the whole file as ${refId}.`)

    const related = findRefs(body).filter((ref) => ref !== refId)

    return {
      records: [
        {
          ref_id: refId,
          type,
          title: titleFromFileName(fileName),
          body: body === '' ? null : body,
          status: null,
          owner: null,
          occurred_at: null,
          metadata: { related, blocked_by: [] },
        },
      ],
      warnings,
      errors: [],
      skipped: 0,
    }
  }

  const records: NormalisedRecord[] = []
  const seen = new Set<string>()
  let skipped = 0

  for (const section of sections) {
    if (seen.has(section.refId)) {
      warnings.push(`${fileName}: duplicate heading for ${section.refId}; kept the first one.`)
      skipped += 1
      continue
    }

    seen.add(section.refId)

    const fields = extractFields(section.lines)
    const body = fields.bodyLines.join('\n').trim()
    const occurredAt = parseDateValue(fields.date, section.refId, warnings)

    let title = section.headingTitle

    if (!title) {
      title = section.refId
      warnings.push(`${fileName}: ${section.refId} has no title in its heading.`)
    }

    const related = [
      ...new Set([...fields.related, ...findRefs(body), ...fields.blockedBy]),
    ].filter((ref) => ref !== section.refId)

    const metadata: NormalisedMetadata = {
      ...emptyMetadata(),
      related,
      blocked_by: [...new Set(fields.blockedBy)].filter((ref) => ref !== section.refId),
    }

    records.push({
      ref_id: section.refId,
      type: refType(section.refId) ?? typeFromFileName(fileName),
      title,
      body: body === '' ? null : body,
      status: fields.status,
      owner: fields.owner,
      occurred_at: occurredAt,
      metadata,
    })
  }

  return { records, warnings, errors: [], skipped }
}
