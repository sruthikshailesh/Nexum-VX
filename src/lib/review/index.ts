import type { EvidenceState, FindingRow, ReviewStatus } from '@/types/database'

/**
 * Pure review-workflow logic: transitions, validation, effective values and
 * optimistic snapshots. Mirrors the rules in review_finding() exactly.
 */

export type ReviewReason = 'false_positive' | 'not_relevant' | 'already_fixed' | 'other'

export const REVIEW_REASONS: Array<{ value: ReviewReason; label: string }> = [
  { value: 'false_positive', label: 'False positive' },
  { value: 'not_relevant', label: 'Not relevant' },
  { value: 'already_fixed', label: 'Already fixed' },
  { value: 'other', label: 'Other' },
]

export const REVIEW_MEANINGS: Record<ReviewStatus, string> = {
  pending: 'Open for review.',
  accepted: 'This finding is correct and can be used in outputs.',
  corrected: 'This finding is partly right. I am fixing the state or the wording.',
  rejected: 'This finding is wrong or not relevant.',
}

export const REVIEW_DECISIONS = ['accepted', 'corrected', 'rejected'] as const
export type ReviewDecision = (typeof REVIEW_DECISIONS)[number]

export const NOTE_MAX = 500
export const SUMMARY_MAX = 600

const TRANSITIONS: Record<ReviewStatus, ReviewStatus[]> = {
  pending: ['accepted', 'corrected', 'rejected'],
  accepted: ['corrected', 'rejected', 'pending'],
  corrected: ['accepted', 'rejected', 'pending'],
  rejected: ['accepted', 'corrected', 'pending'],
}

export function canTransition(from: ReviewStatus, to: ReviewStatus): boolean {
  if (from === to) {
    return false
  }

  return TRANSITIONS[from].includes(to)
}

export interface ReviewInput {
  decision: ReviewStatus
  note?: string | null
  reason?: ReviewReason | null
  correctedState?: EvidenceState | null
  correctedSummary?: string | null
}

export type ReviewFieldName = 'note' | 'reason' | 'correctedState' | 'correctedSummary' | 'form'

export type ReviewFieldErrors = Partial<Record<ReviewFieldName, string>>

export interface ReviewValidation {
  ok: boolean
  errors: ReviewFieldErrors
}

export type ReviewTarget = Pick<FindingRow, 'state' | 'summary' | 'review_status'>

export function isReviewReason(value: string | null | undefined): value is ReviewReason {
  return REVIEW_REASONS.some((reason) => reason.value === value)
}

function trimOrNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim()
  return trimmed.length > 0 ? trimmed : null
}

/** Same rules as review_finding(); the client refuses before the request. */
export function validateReview(target: ReviewTarget, input: ReviewInput): ReviewValidation {
  const errors: ReviewFieldErrors = {}

  if (!canTransition(target.review_status, input.decision)) {
    errors.form =
      input.decision === 'pending'
        ? 'This finding is already open for review.'
        : 'This finding is already reviewed. Reopen it before choosing another decision.'
  }

  const note = trimOrNull(input.note)

  if (note && note.length > NOTE_MAX) {
    errors.note = `Keep the note to ${NOTE_MAX} characters or fewer.`
  }

  if (input.decision === 'rejected') {
    if (!input.reason) {
      errors.reason = 'Choose a reason for rejecting this finding.'
    } else if (!isReviewReason(input.reason)) {
      errors.reason = 'Choose a valid rejection reason.'
    }
  }

  if (input.decision === 'corrected') {
    const summary = trimOrNull(input.correctedSummary)
    const engineSummary = (target.summary ?? '').trim()

    if (!input.correctedState && !summary) {
      errors.form = 'Provide a corrected state or a corrected summary.'
    }

    if (summary && summary.length > SUMMARY_MAX) {
      errors.correctedSummary = `Keep the corrected summary to ${SUMMARY_MAX} characters or fewer.`
    }

    const sameState = input.correctedState === target.state
    const sameSummary = summary === null || summary === engineSummary

    if (sameState && sameSummary) {
      errors.form = 'Choose a different state or edit the summary so the correction is meaningful.'
    }
  }

  return { ok: Object.keys(errors).length === 0, errors }
}

export interface EffectiveFinding {
  review_status: ReviewStatus
  state: EvidenceState
  summary: string | null
  human_state: EvidenceState | null
  human_summary: string | null
}

export function effectiveState(finding: EffectiveFinding): EvidenceState {
  if (finding.review_status === 'corrected' && finding.human_state) {
    return finding.human_state
  }

  return finding.state
}

export function effectiveSummary(finding: EffectiveFinding): string | null {
  if (finding.review_status === 'corrected' && finding.human_summary) {
    return finding.human_summary
  }

  return finding.summary
}

// ---------------------------------------------------------------------------
// Optimistic updates
// ---------------------------------------------------------------------------

export interface ReviewFieldsSnapshot {
  review_status: ReviewStatus
  needs_rereview: boolean
  reviewed_at: string | null
  reviewed_by: string | null
  human_state: EvidenceState | null
  human_summary: string | null
}

export type ReviewFieldsFinding = ReviewFieldsSnapshot

export function snapshotReviewFields(finding: ReviewFieldsFinding): ReviewFieldsSnapshot {
  return {
    review_status: finding.review_status,
    needs_rereview: finding.needs_rereview,
    reviewed_at: finding.reviewed_at,
    reviewed_by: finding.reviewed_by,
    human_state: finding.human_state,
    human_summary: finding.human_summary,
  }
}

/** The fields review_finding() writes, computed locally for an instant update. */
export function optimisticFields(
  input: ReviewInput,
  reviewerId: string,
  at: Date = new Date(),
): ReviewFieldsSnapshot {
  const reviewed = input.decision !== 'pending'

  return {
    review_status: input.decision,
    needs_rereview: false,
    reviewed_at: reviewed ? at.toISOString() : null,
    reviewed_by: reviewed ? reviewerId : null,
    human_state: input.decision === 'corrected' ? (input.correctedState ?? null) : null,
    human_summary:
      input.decision === 'corrected' ? trimOrNull(input.correctedSummary) : null,
  }
}

export function restoreFields<T extends ReviewFieldsSnapshot>(
  finding: T,
  snapshot: ReviewFieldsSnapshot,
): T {
  return { ...finding, ...snapshot }
}

// ---------------------------------------------------------------------------
// Undo
// ---------------------------------------------------------------------------

export interface PreviousReview {
  status: ReviewStatus
  humanState: EvidenceState | null
  humanSummary: string | null
  reason?: ReviewReason | null
}

/**
 * Restores the previous decision by recording another review with it.
 * Rejected still needs a reason, so an earlier reason is reused, then "other".
 */
export function undoInput(previous: PreviousReview): ReviewInput {
  const note = 'Review undone'

  if (previous.status === 'corrected') {
    if (!previous.humanState && !previous.humanSummary) {
      return { decision: 'pending', note }
    }

    return {
      decision: 'corrected',
      note,
      correctedState: previous.humanState,
      correctedSummary: previous.humanSummary,
    }
  }

  if (previous.status === 'rejected') {
    return {
      decision: 'rejected',
      note,
      reason: isReviewReason(previous.reason) ? previous.reason : 'other',
    }
  }

  return { decision: previous.status, note }
}
