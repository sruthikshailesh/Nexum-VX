export type RefType = 'document' | 'meeting' | 'issue' | 'task' | 'pr' | 'commit'

const REF_PATTERN_SOURCE = '\\b(ARCH|DOC|MEETING|ISSUE|TASK|PR|COMMIT)[-_](\\d+)\\b'

export const REF_PATTERN = new RegExp(REF_PATTERN_SOURCE, 'gi')

const REF_ID_PATTERN = /^(ARCH|DOC|MEETING|ISSUE|TASK|PR|COMMIT)[-_](\d+)$/i

const TYPE_BY_PREFIX: Record<string, RefType> = {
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

export function normaliseRef(ref: string): string {
  const parsed = parseRef(ref)

  if (!parsed) {
    return ref.trim()
  }

  return `${parsed.prefix}-${parsed.number.padStart(3, '0')}`
}

export function refType(ref: string): RefType | null {
  const parsed = parseRef(ref)

  if (!parsed) {
    return null
  }

  return TYPE_BY_PREFIX[parsed.prefix] ?? null
}

export function findRefs(text: string): string[] {
  const pattern = new RegExp(REF_PATTERN.source, 'gi')
  const found = new Set<string>()

  for (const match of text.matchAll(pattern)) {
    found.add(normaliseRef(match[0]))
  }

  return [...found]
}