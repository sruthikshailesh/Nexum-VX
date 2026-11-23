import { requireSupabase } from '@/lib/supabase'
import { invalidateCache, PROJECT_CACHE_PREFIX } from '@/lib/api/cache'
import type { ReviewInput, ReviewReason } from '@/lib/review'
import { isReviewReason } from '@/lib/review'
import type {
  EvidenceState,
  FindingRow,
  Json,
  ReviewRow,
  ReviewStatus,
} from '@/types/database'

/**
 * Review API: every decision goes through the review_finding() RPC so the
 * database is the only writer and the review history stays append-only.
 */

export const STALE_FINDING_MESSAGE =
  'This finding changed since you opened it. Reload to review the latest evidence.'

export type ReviewErrorCode = 'stale_finding' | 'invalid_review' | 'not_allowed' | 'unknown'

export class ReviewError extends Error {
  readonly code: ReviewErrorCode
  readonly field?: 'note' | 'reason' | 'correctedState' | 'correctedSummary' | 'form'

  constructor(
    code: ReviewErrorCode,
    message: string,
    field?: ReviewError['field'],
  ) {
    super(message)
    this.name = 'ReviewError'
    this.code = code
    this.field = field
  }
}

function rawMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message
  }

  if (typeof error === 'object' && error !== null && 'message' in error) {
    const message = (error as { message: unknown }).message
    return typeof message === 'string' ? message : String(message)
  }

  return String(error)
}

function fieldForMessage(message: string): ReviewError['field'] {
  const lower = message.toLowerCase()

  if (lower.includes('note')) return 'note'
  if (lower.includes('reason')) return 'reason'
  // "Choose a different state or edit the summary" is a state error.
  if (lower.includes('state')) return 'correctedState'
  if (lower.includes('summary')) return 'correctedSummary'
  return 'form'
}

/** Maps a Postgres/RPC failure to the message the review UI shows. */
export function mapReviewError(error: unknown): ReviewError {
  if (error instanceof ReviewError) {
    return error
  }

  const message = rawMessage(error)

  if (message.includes('stale_finding')) {
    return new ReviewError('stale_finding', STALE_FINDING_MESSAGE)
  }

  if (message.includes('invalid_review')) {
    const detail = message.replace(/^.*invalid_review:\s*/i, '').trim()
    const text =
      detail.length > 0 && !detail.startsWith('invalid_review')
        ? detail
        : 'This review could not be saved. Check the fields and try again.'

    if (/not allowed|not owner|permission/i.test(message)) {
      return new ReviewError(
        'not_allowed',
        'You are not allowed to review findings in this project.',
        'form',
      )
    }

    return new ReviewError('invalid_review', text, fieldForMessage(text))
  }

  return new ReviewError('unknown', message || 'The review could not be saved.')
}

export interface ReviewRecord extends ReviewRow {
  reviewerName: string
}

export interface ReviewCounts {
  pending: number
  accepted: number
  corrected: number
  rejected: number
  needsRereview: number
  total: number
}

export function emptyReviewCounts(): ReviewCounts {
  return {
    pending: 0,
    accepted: 0,
    corrected: 0,
    rejected: 0,
    needsRereview: 0,
    total: 0,
  }
}

function readCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

export function parseReviewCounts(value: Json | null | undefined): ReviewCounts {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return emptyReviewCounts()
  }

  const record = value as Record<string, Json | undefined>

  return {
    pending: readCount(record.pending),
    accepted: readCount(record.accepted),
    corrected: readCount(record.corrected),
    rejected: readCount(record.rejected),
    needsRereview: readCount(record.needs_rereview),
    total: readCount(record.total),
  }
}

export interface ReviewResult {
  findingId: string
  reviewStatus: ReviewStatus
  reviewId: string
  needsRereview: boolean
}

function parseReviewResult(data: Json, fallbackId: string): ReviewResult {
  const record =
    data && typeof data === 'object' && !Array.isArray(data)
      ? (data as Record<string, Json | undefined>)
      : {}

  const status = record.review_status

  if (
    status !== 'pending' &&
    status !== 'accepted' &&
    status !== 'corrected' &&
    status !== 'rejected'
  ) {
    throw new ReviewError('unknown', 'The review was saved but the response was unreadable.')
  }

  return {
    findingId: typeof record.finding_id === 'string' ? record.finding_id : fallbackId,
    reviewStatus: status,
    reviewId: typeof record.review_id === 'string' ? record.review_id : '',
    needsRereview: false,
  }
}

export interface ReviewFindingParams {
  findingId: string
  input: ReviewInput
  /** The hash the reviewer was looking at; the database refuses a mismatch. */
  expectedHash: string | null
}

export async function reviewFinding({
  findingId,
  input,
  expectedHash,
}: ReviewFindingParams): Promise<ReviewResult> {
  const { data, error } = await requireSupabase().rpc('review_finding', {
    p_finding_id: findingId,
    p_decision: input.decision,
    p_note: input.note?.trim() || null,
    p_reason: input.decision === 'rejected' ? (input.reason ?? null) : null,
    p_corrected_state: input.decision === 'corrected' ? (input.correctedState ?? null) : null,
    p_corrected_summary:
      input.decision === 'corrected' ? input.correctedSummary?.trim() || null : null,
    p_expected_hash: expectedHash,
  })

  if (error) {
    console.error('[reviews] review_finding failed', error)
    throw mapReviewError(error)
  }

  // Counts, progress and the reviewed view all read project-scoped caches.
  invalidateCache(PROJECT_CACHE_PREFIX)

  return parseReviewResult(data, findingId)
}

export function reopenFinding(findingId: string, expectedHash: string | null): Promise<ReviewResult> {
  return reviewFinding({ findingId, expectedHash, input: { decision: 'pending' } })
}

export interface ReviewFindingTarget {
  id: string
  evidence_hash: string | null
}

export interface BulkReviewResult {
  findingId: string
  ok: boolean
  result?: ReviewResult
  error?: ReviewError
}

/**
 * Reviews findings one at a time. A failure is reported for that finding and
 * the batch continues; nothing is rolled back across findings.
 */
export async function bulkReview(
  targets: ReviewFindingTarget[],
  input: ReviewInput,
): Promise<BulkReviewResult[]> {
  const results: BulkReviewResult[] = []

  for (const target of targets) {
    try {
      const result = await reviewFinding({
        findingId: target.id,
        input,
        expectedHash: target.evidence_hash,
      })
      results.push({ findingId: target.id, ok: true, result })
    } catch (error) {
      console.error('[reviews] bulk review failed for finding', target.id, error)
      results.push({
        findingId: target.id,
        ok: false,
        error: mapReviewError(error),
      })
    }
  }

  return results
}

async function reviewerNames(ids: string[]): Promise<Map<string, string>> {
  const names = new Map<string, string>()
  const unique = [...new Set(ids)]

  if (unique.length === 0) {
    return names
  }

  const client = requireSupabase()
  const { data, error } = await client
    .from('profiles')
    .select('id, display_name')
    .in('id', unique)

  if (error) {
    console.error('[reviews] could not load reviewer profiles', error)
  }

  for (const row of data ?? []) {
    if (row.display_name?.trim()) {
      names.set(row.id, row.display_name.trim())
    }
  }

  return names
}

const WORKSPACE_MEMBER = 'Workspace member'

function displayName(
  reviewerId: string,
  names: Map<string, string>,
  currentUserId: string | null,
): string {
  return names.get(reviewerId) ?? (reviewerId === currentUserId ? 'You' : WORKSPACE_MEMBER)
}

async function currentUserId(): Promise<string | null> {
  const { data, error } = await requireSupabase().auth.getUser()

  if (error) {
    console.error('[reviews] could not read the current user', error)
    return null
  }

  return data.user?.id ?? null
}

function toReviewRecord(row: ReviewRow, names: Map<string, string>, userId: string | null): ReviewRecord {
  return {
    ...row,
    reason: isReviewReason(row.reason) ? row.reason : null,
    reviewerName: displayName(row.reviewer_id, names, userId),
  }
}

/** Every review for a finding, newest first, with reviewer display names. */
export async function listReviews(findingId: string): Promise<ReviewRecord[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('reviews')
    .select('*')
    .eq('finding_id', findingId)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('[reviews] listReviews failed', error)
    throw mapReviewError(error)
  }

  const rows = (data ?? []) as ReviewRow[]
  const [names, userId] = await Promise.all([
    reviewerNames(rows.map((row) => row.reviewer_id)),
    currentUserId(),
  ])

  return rows.map((row) => toReviewRecord(row, names, userId))
}

/** Latest review per finding for a whole list, in one round trip plus profiles. */
export async function listLatestReviewsForFindings(
  findingIds: string[],
): Promise<Map<string, ReviewRecord>> {
  const latest = new Map<string, ReviewRecord>()

  if (findingIds.length === 0) {
    return latest
  }

  const client = requireSupabase()
  const { data, error } = await client
    .from('reviews')
    .select('*')
    .in('finding_id', findingIds)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('[reviews] listLatestReviewsForFindings failed', error)
    throw mapReviewError(error)
  }

  const rows = (data ?? []) as ReviewRow[]
  const [names, userId] = await Promise.all([
    reviewerNames(rows.map((row) => row.reviewer_id)),
    currentUserId(),
  ])

  for (const row of rows) {
    if (!latest.has(row.finding_id)) {
      latest.set(row.finding_id, toReviewRecord(row, names, userId))
    }
  }

  return latest
}

export async function reviewCounts(projectId: string): Promise<ReviewCounts> {
  const { data, error } = await requireSupabase().rpc('review_counts', {
    p_project_id: projectId,
  })

  if (error) {
    console.error('[reviews] review_counts failed', error)
    throw mapReviewError(error)
  }

  return parseReviewCounts(data)
}

/** The reason a reviewer picked, for history labels. */
export function reviewReasonLabel(reason: ReviewReason | null | undefined): string {
  switch (reason) {
    case 'false_positive':
      return 'False positive'
    case 'not_relevant':
      return 'Not relevant'
    case 'already_fixed':
      return 'Already fixed'
    case 'other':
      return 'Other'
    default:
      return ''
  }
}

/** Narrowing helper used by the UI when a server finding is refreshed. */
export function reviewStatusOf(finding: Pick<FindingRow, 'review_status'>): ReviewStatus {
  return finding.review_status
}

export function reviewFieldsFromFinding(finding: FindingRow): {
  humanState: EvidenceState | null
  humanSummary: string | null
} {
  return {
    humanState: finding.human_state ?? null,
    humanSummary: finding.human_summary ?? null,
  }
}
