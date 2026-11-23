import { collapseWhitespace } from './util.ts'

const ALLOWED_KINDS = new Set(['technical', 'business', 'decision'])
const ALLOWED_ASSERTIONS = new Set(['states', 'negates', 'plans', 'completed', 'undecided'])

export function normalizeForMatch(s: string): string {
  return collapseWhitespace(s).toLowerCase()
}

export function appearsVerbatim(excerpt: string, haystack: string): boolean {
  if (!excerpt) return false
  return normalizeForMatch(haystack).includes(normalizeForMatch(excerpt))
}

export interface ValidatedClaim {
  statement: string
  kind: 'technical' | 'business' | 'decision'
  subject: string
  assertion: 'states' | 'negates' | 'plans' | 'completed' | 'undecided'
  excerpt: string
  confidence: number
}

export function validateClaim(raw: unknown, recordText: string): ValidatedClaim | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const statement = typeof r.statement === 'string' ? r.statement.trim() : ''
  const kind = typeof r.kind === 'string' ? r.kind : ''
  const subject = typeof r.subject === 'string' ? r.subject.trim() : ''
  const assertion = typeof r.assertion === 'string' ? r.assertion : ''
  const excerpt = typeof r.excerpt === 'string' ? r.excerpt.trim() : ''
  const confidence = typeof r.confidence === 'number' ? r.confidence : Number.NaN

  if (!statement || statement.length >= 240) return null
  if (!ALLOWED_KINDS.has(kind)) return null
  if (!subject) return null
  if (!ALLOWED_ASSERTIONS.has(assertion)) return null
  if (!excerpt) return null
  if (!appearsVerbatim(excerpt, recordText)) return null
  if (Number.isNaN(confidence) || confidence < 0 || confidence > 1) return null

  return {
    statement,
    kind: kind as ValidatedClaim['kind'],
    subject,
    assertion: assertion as ValidatedClaim['assertion'],
    excerpt,
    confidence,
  }
}

export function validateAssessment(
  raw: unknown,
  candidateText: string,
  allowedRef: string,
): { ref_id: string; stance: 'supports' | 'contradicts' | 'mentions' | 'none'; excerpt: string; reason: string; rejected: boolean } | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const ref_id = typeof r.ref_id === 'string' ? r.ref_id : ''
  if (ref_id !== allowedRef) return null
  const stanceRaw = typeof r.stance === 'string' ? r.stance : ''
  if (!['supports', 'contradicts', 'mentions', 'none'].includes(stanceRaw)) return null
  let stance = stanceRaw as 'supports' | 'contradicts' | 'mentions' | 'none'
  const excerpt = typeof r.excerpt === 'string' ? r.excerpt.trim() : ''
  const reason = typeof r.reason === 'string' ? r.reason.trim().slice(0, 200) : ''
  let rejected = false
  if ((stance === 'supports' || stance === 'contradicts') && excerpt) {
    if (!appearsVerbatim(excerpt, candidateText)) {
      stance = 'mentions'
      rejected = true
    }
  }
  return { ref_id, stance, excerpt, reason, rejected }
}