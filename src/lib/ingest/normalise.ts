import { normaliseRef } from '@/lib/refs'
import type { Json, RecordType } from '@/types/database'
import { ALLOWED_RECORD_TYPES_LABEL } from '@/lib/ingest/types'
import type { NormalisedMetadata, NormalisedRecord } from '@/lib/ingest/types'

const TYPE_BY_PREFIX: Record<string, RecordType> = {
  ARCH: 'document',
  DOC: 'document',
  MEETING: 'meeting',
  ISSUE: 'issue',
  TASK: 'task',
  PR: 'pr',
  COMMIT: 'commit',
}

const PREFIX_BY_TYPE: Record<RecordType, string> = {
  document: 'DOC',
  meeting: 'MEETING',
  issue: 'ISSUE',
  task: 'TASK',
  pr: 'PR',
  commit: 'COMMIT',
}

const TYPE_SYNONYMS: Record<string, RecordType> = {
  document: 'document',
  documents: 'document',
  doc: 'document',
  docs: 'document',
  meeting: 'meeting',
  meetings: 'meeting',
  issue: 'issue',
  issues: 'issue',
  task: 'task',
  tasks: 'task',
  pr: 'pr',
  prs: 'pr',
  pullrequest: 'pr',
  mergerequest: 'pr',
  commit: 'commit',
  commits: 'commit',
}

/**
 * Header/field aliases. Matching ignores case, whitespace and separators, so
 * `external_id`, `externalId` and `External ID` all resolve to the same field.
 */
const FIELD_ALIASES = {
  ref: ['ref_id', 'external_id', 'externalId', 'id', 'key', 'identifier', 'number', 'ref'],
  type: ['type'],
  // `message` is a title as well as a body (commit exports), so it is listed in both.
  title: ['title', 'name', 'subject', 'message'],
  body: ['body', 'content', 'description', 'message', 'text', 'details', 'notes', 'summary'],
  status: ['status', 'state'],
  owner: ['owner', 'author', 'assignee'],
  date: ['date', 'created_at', 'merged_at', 'committed_at', 'occurred_at', 'updated_at'],
  related: ['references', 'related', 'refs', 'linked', 'links', 'related_ids'],
  blocked: ['blocked_by', 'blockedBy', 'blocks_on', 'depends_on', 'blocked'],
} as const

export function extensionOf(fileName: string): string {
  const name = fileName.split(/[\\/]/).pop() ?? fileName
  const dot = name.lastIndexOf('.')
  return dot === -1 ? '' : name.slice(dot).toLowerCase()
}

export function baseName(fileName: string): string {
  const name = fileName.split(/[\\/]/).pop() ?? fileName
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(0, dot) : name
}

/** Human-friendly label from a file name, e.g. "release_notes.md" -> "Release notes". */
export function titleFromFileName(fileName: string): string {
  const base = baseName(fileName).replace(/[-_]+/g, ' ').trim()

  if (!base) {
    return 'Untitled file'
  }

  return base.charAt(0).toUpperCase() + base.slice(1)
}

/** A stable, readable ref for files that do not contain ref IDs of their own. */
export function deriveRefFromFileName(fileName: string): string {
  const base = baseName(fileName)
    .normalize('NFKD')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toUpperCase()

  return base || 'UNSTRUCTURED'
}

export function typeFromFileName(fileName: string): RecordType {
  const name = baseName(fileName).toLowerCase()

  if (/meeting|minutes|standup|retro/.test(name)) {
    return 'meeting'
  }

  if (/issue|bug|ticket/.test(name)) {
    return 'issue'
  }

  if (/task|todo|backlog/.test(name)) {
    return 'task'
  }

  if (/commit/.test(name)) {
    return 'commit'
  }

  if (/prs?($|[^a-z])|pull[-_ ]?request/.test(name)) {
    return 'pr'
  }

  return 'document'
}

/** Type from the ref prefix, then the file name, then `document`. */
export function detectRecordType(refId: string, fileName: string): RecordType {
  const prefix = /^([a-zA-Z]+)/.exec(refId.trim())?.[1]?.toUpperCase()

  if (prefix && TYPE_BY_PREFIX[prefix]) {
    return TYPE_BY_PREFIX[prefix]
  }

  return typeFromFileName(fileName)
}

/** Lowercase alphanumerics only: `external_id`, `externalId` and `External ID` agree. */
function canonicalKey(key: string): string {
  return key
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
}

/** A type stated by the file, or null when it is not one of the six record types. */
export function parseRecordType(value: string): RecordType | null {
  return TYPE_SYNONYMS[canonicalKey(value)] ?? null
}

export function synthesiseRef(type: RecordType, index: number): string {
  return `${PREFIX_BY_TYPE[type]}-${String(index + 1).padStart(3, '0')}`
}

function asText(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim()
    return trimmed === '' ? null : trimmed
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value)
  }

  if (typeof value === 'boolean') {
    return String(value)
  }

  return null
}

function indexKeys(raw: Record<string, unknown>): Map<string, string[]> {
  const index = new Map<string, string[]>()

  for (const key of Object.keys(raw)) {
    const canonical = canonicalKey(key)

    if (canonical === '') {
      continue
    }

    const originals = index.get(canonical) ?? []
    originals.push(key)
    index.set(canonical, originals)
  }

  return index
}

/** First usable value among `aliases`, marking every alias key it touches as used. */
function pickField(
  raw: Record<string, unknown>,
  index: Map<string, string[]>,
  aliases: readonly string[],
  used: Set<string>,
): unknown {
  for (const alias of aliases) {
    const originals = index.get(canonicalKey(alias))

    if (!originals) {
      continue
    }

    for (const original of originals) {
      used.add(original)
      const value = raw[original]

      if (asText(value) !== null || (typeof value === 'object' && value !== null)) {
        return value
      }
    }
  }

  return undefined
}

/** Array of refs from an array or a comma/semicolon/space separated string. */
export function readRefList(value: unknown): string[] {
  const raw: unknown[] = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/[,;\s]+/)
      : []

  const refs = raw
    .map((item) => {
      if (typeof item === 'string') {
        return item.trim()
      }

      return typeof item === 'number' ? String(item) : ''
    })
    .filter((item) => item !== '')
    .map((item) => normaliseRef(item))

  return [...new Set(refs)]
}

export function parseDateValue(value: unknown, label: string, warnings: string[]): string | null {
  if (value === null || value === undefined) {
    return null
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    const fromNumber = new Date(value)

    if (!Number.isNaN(fromNumber.getTime())) {
      return fromNumber.toISOString()
    }
  }

  const text = asText(value)

  if (!text) {
    return null
  }

  const parsed = new Date(text)

  if (Number.isNaN(parsed.getTime())) {
    warnings.push(`${label}: could not parse date "${text}".`)
    return null
  }

  return parsed.toISOString()
}

function toJsonValue(value: unknown): Json | undefined {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return value
  }

  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null
  }

  if (Array.isArray(value)) {
    return value.map((item) => toJsonValue(item) ?? null)
  }

  if (typeof value === 'object') {
    const result: { [key: string]: Json | undefined } = {}

    for (const [key, item] of Object.entries(value)) {
      result[key] = toJsonValue(item)
    }

    return result
  }

  return undefined
}

export interface MapOptions {
  fileName: string
  /** Zero-based position of the item inside the file. */
  index: number
  warnings: string[]
}

/** A mapped record, or the row-level error that rejected the row. */
export type MapOutcome = { record: NormalisedRecord } | { error: string }

/**
 * Maps a raw JSON/CSV/front-matter object onto a normalised record. Common field
 * aliases are recognised; everything else is preserved under `metadata`. A row
 * that states an unknown type is rejected with a row-level error.
 */
export function mapRawRecord(
  raw: Record<string, unknown>,
  { fileName, index, warnings }: MapOptions,
): MapOutcome {
  if (Array.isArray(raw)) {
    return { error: `Row ${index + 1}: item is not an object; skipped.` }
  }

  const keys = indexKeys(raw)
  const used = new Set<string>()

  const refRaw = asText(pickField(raw, keys, FIELD_ALIASES.ref, used))
  const refIdFromRaw = refRaw === null ? null : normaliseRef(refRaw)

  const typeRaw = asText(pickField(raw, keys, FIELD_ALIASES.type, used))
  let type: RecordType

  if (typeRaw !== null) {
    const parsedType = parseRecordType(typeRaw)

    if (parsedType === null) {
      return {
        error: `Row ${index + 1} (${refIdFromRaw ?? 'no ref'}): unknown type '${typeRaw}'. Allowed: ${ALLOWED_RECORD_TYPES_LABEL}`,
      }
    }

    type = parsedType
  } else {
    type = detectRecordType(refRaw ?? '', fileName)
  }

  const refId = refIdFromRaw ?? synthesiseRef(type, index)

  if (refIdFromRaw === null) {
    warnings.push(`${fileName}: item ${index + 1} has no ref ID; using ${refId}.`)
  }

  const titleRaw = asText(pickField(raw, keys, FIELD_ALIASES.title, used))
  let title = titleRaw

  if (!title) {
    title = refId
    warnings.push(`${fileName}: ${refId} has no title; using the reference as the title.`)
  }

  const body = asText(pickField(raw, keys, FIELD_ALIASES.body, used))
  const status = asText(pickField(raw, keys, FIELD_ALIASES.status, used))
  const owner = asText(pickField(raw, keys, FIELD_ALIASES.owner, used))
  const occurredAt = parseDateValue(pickField(raw, keys, FIELD_ALIASES.date, used), refId, warnings)

  const related = readRefList(pickField(raw, keys, FIELD_ALIASES.related, used)).filter(
    (ref) => ref !== refId,
  )
  const blockedBy = readRefList(pickField(raw, keys, FIELD_ALIASES.blocked, used)).filter(
    (ref) => ref !== refId,
  )

  const metadata: NormalisedMetadata = {
    related: [...new Set([...related, ...blockedBy])].filter((ref) => ref !== refId),
    blocked_by: blockedBy,
  }

  for (const [key, value] of Object.entries(raw)) {
    if (used.has(key) || value === undefined || value === null || value === '') {
      continue
    }

    const metaKey = key.trim()

    if (!metaKey) {
      continue
    }

    const jsonValue = toJsonValue(value)

    if (jsonValue !== undefined) {
      metadata[metaKey] = jsonValue
    }
  }

  return {
    record: {
      ref_id: refId,
      type,
      title,
      body: body ?? null,
      status: status ?? null,
      owner: owner ?? null,
      occurred_at: occurredAt,
      metadata,
    },
  }
}
