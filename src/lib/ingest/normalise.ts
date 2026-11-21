import { normaliseRef } from '@/lib/refs'
import type { Json, RecordType } from '@/types/database'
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

const REF_KEYS = ['ref_id', 'refId', 'ref', 'id', 'number']
const TITLE_KEYS = ['title', 'name', 'subject', 'message']
const BODY_KEYS = ['body', 'description', 'details', 'notes', 'summary']
const STATUS_KEYS = ['status', 'state']
const OWNER_KEYS = ['owner', 'author', 'assignee', 'user']
const DATE_KEYS = [
  'date',
  'occurred_at',
  'occurredAt',
  'created_at',
  'createdAt',
  'committed_at',
  'committedAt',
  'merged_at',
  'mergedAt',
  'updated_at',
]
const RELATED_KEYS = ['related', 'related_ids', 'relatedIds', 'links']
const BLOCKED_KEYS = ['blocked_by', 'blockedBy', 'blocked']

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

/** Reads the first non-empty value among `keys`, marking every present key as used. */
function pick(raw: Record<string, unknown>, keys: string[], used: Set<string>): unknown {
  for (const key of keys) {
    if (!(key in raw)) {
      continue
    }

    used.add(key)
    const value = raw[key]

    if (asText(value) !== null || (typeof value === 'object' && value !== null)) {
      return value
    }
  }

  return undefined
}

/** Array of refs from an array or a comma/semicolon separated string. */
export function readRefList(value: unknown): string[] {
  const raw: unknown[] = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/[,;]/)
      : []

  const refs = raw
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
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

/**
 * Maps a raw JSON/CSV object onto a normalised record. Common field aliases are
 * recognised; everything else is preserved under `metadata`.
 */
export function mapRawRecord(
  raw: Record<string, unknown>,
  { fileName, index, warnings }: MapOptions,
): NormalisedRecord | null {
  if (Array.isArray(raw)) {
    warnings.push(`${fileName}: item ${index + 1} is not an object; skipped.`)
    return null
  }

  const used = new Set<string>()

  const refRaw = asText(pick(raw, REF_KEYS, used))
  const type = detectRecordType(refRaw ?? '', fileName)
  const refId = refRaw ? normaliseRef(refRaw) : synthesiseRef(type, index)

  if (!refRaw) {
    warnings.push(`${fileName}: item ${index + 1} has no ref ID; using ${refId}.`)
  }

  const titleRaw = asText(pick(raw, TITLE_KEYS, used))
  let title = titleRaw

  if (!title) {
    title = refId
    warnings.push(`${fileName}: ${refId} has no title; using the reference as the title.`)
  }

  let body = asText(pick(raw, BODY_KEYS, used))

  if (!body && titleRaw && titleRaw === asText(raw.message)) {
    body = titleRaw
  }

  const status = asText(pick(raw, STATUS_KEYS, used))
  const owner = asText(pick(raw, OWNER_KEYS, used))
  const occurredAt = parseDateValue(pick(raw, DATE_KEYS, used), refId, warnings)

  const related = readRefList(pick(raw, RELATED_KEYS, used)).filter((ref) => ref !== refId)
  const blockedBy = readRefList(pick(raw, BLOCKED_KEYS, used)).filter((ref) => ref !== refId)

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
    ref_id: refId,
    type,
    title,
    body: body ?? null,
    status: status ?? null,
    owner: owner ?? null,
    occurred_at: occurredAt,
    metadata,
  }
}
