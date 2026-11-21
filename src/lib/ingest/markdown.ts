import { findRefs, normaliseRef, refType } from '@/lib/refs'
import {
  deriveRefFromFileName,
  parseDateValue,
  readRefList,
  titleFromFileName,
  typeFromFileName,
} from '@/lib/ingest/normalise'
import type { NormalisedMetadata, NormalisedRecord, ParseResult } from '@/lib/ingest/types'

const HEADING =
  /^#{1,6}\s+((?:ARCH|DOC|MEETING|ISSUE|TASK|PR|COMMIT)[-_]\d+)\s*(?:[:\-–—]\s*(.*))?$/i

const KEY_LINE =
  /^\s*(?:\*\*)?(status|owner|date|blocked by|blocked_by|related)(?:\*\*)?\s*:\s*(?:\*\*)?(.+?)(?:\*\*)?\s*$/i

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
        } else if (key === 'related' || key === 'blocked by') {
          const refs = readRefList(value)

          if (key === 'related') {
            fields.related.push(...refs)
          } else {
            fields.blockedBy.push(...refs)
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
 * Markdown files contain one record per ref-ID heading ("## ARCH-001: Title" or
 * "## MEETING-002 - Title"). Files without such headings become one record whose
 * ref ID is derived from the file name.
 */
export function parseMarkdown(text: string, fileName: string): ParseResult {
  const warnings: string[] = []
  const records: NormalisedRecord[] = []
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
    }
  }

  const seen = new Set<string>()

  for (const section of sections) {
    if (seen.has(section.refId)) {
      warnings.push(`${fileName}: duplicate heading for ${section.refId}; kept the first one.`)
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

  return { records, warnings, errors: [] }
}
