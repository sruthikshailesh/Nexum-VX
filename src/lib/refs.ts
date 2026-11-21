import type { RecordType } from '@/types/database'

/**
 * Matches a NEXUM record reference such as PR-005, pr_5 or MEETING-002.
 * Global and case-insensitive; callers that need to iterate should build a
 * fresh regex from `source` so the shared `lastIndex` is never mutated.
 */
export const REF_PATTERN = /\b(ARCH|DOC|MEETING|ISSUE|TASK|PR|COMMIT)[-_](\d+)\b/gi

const REF_ID_PATTERN = /^(ARCH|DOC|MEETING|ISSUE|TASK|PR|COMMIT)[-_](\d+)$/i

const TYPE_BY_PREFIX: Record<string, RecordType> = {
  ARCH: 'document',
  DOC: 'document',
  MEETING: 'meeting',
  ISSUE: 'issue',
  TASK: 'task',
  PR: 'pr',
  COMMIT: 'commit',
}

function parseRef(ref: string): { prefix: string; number: string } | null {
  const match = REF_ID_PATTERN.exec(ref.trim())

  if (!match) {
    return null
  }

  return { prefix: match[1].toUpperCase(), number: match[2] }
}

/** "pr_5" -> "PR-005"; "ARCH-001" -> "ARCH-001". Unparseable input is returned trimmed. */
export function normaliseRef(ref: string): string {
  const parsed = parseRef(ref)

  if (!parsed) {
    return ref.trim()
  }

  return `${parsed.prefix}-${parsed.number.padStart(3, '0')}`
}

/** Maps a reference prefix to the record type it denotes, or null if unparseable. */
export function refType(ref: string): RecordType | null {
  const parsed = parseRef(ref)

  if (!parsed) {
    return null
  }

  return TYPE_BY_PREFIX[parsed.prefix] ?? null
}

/** Unique, normalised refs found in text, in order of first appearance. */
export function findRefs(text: string): string[] {
  const pattern = new RegExp(REF_PATTERN.source, 'gi')
  const found = new Set<string>()

  for (const match of text.matchAll(pattern)) {
    found.add(normaliseRef(match[0]))
  }

  return [...found]
}
