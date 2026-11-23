import type { ReviewReason, ReviewValidation } from '@/lib/review'
import {
  REVIEW_MEANINGS,
  REVIEW_REASONS,
  canTransition,
  effectiveState,
  effectiveSummary,
  optimisticFields,
  restoreFields,
  snapshotReviewFields,
  undoInput,
  validateReview,
} from '@/lib/review'
import type { EvidenceState, FindingRow, ReviewStatus } from '@/types/database'
import { describe, expect, it } from 'vitest'

function finding(overrides: Partial<FindingRow> = {}): FindingRow {
  return {
    id: 'f1',
    project_id: 'p1',
    type: 'outdated_doc',
    title: 'Architecture still claims Elasticsearch',
    summary: 'ARCH-001 claims Elasticsearch while later records show removal.',
    state: 'conflicting',
    recommended_action: 'Update ARCH-001.',
    review_status: 'pending',
    created_at: '2026-03-01T00:00:00.000Z',
    rule_id: 'outdated_doc',
    subject: 'ARCH-001',
    fingerprint: 'fp1',
    evidence_hash: 'hash-1',
    reasoning: [],
    open_questions: [],
    caveats: [],
    needs_rereview: false,
    resolved_at: null,
    run_id: null,
    updated_at: '2026-03-01T00:00:00.000Z',
    reviewed_at: null,
    reviewed_by: null,
    human_state: null,
    human_summary: null,
    ...overrides,
  }
}

const CORRECT_STATE: EvidenceState = 'partial'

describe('transition table', () => {
  it('allows pending -> accepted, corrected and rejected', () => {
    expect(canTransition('pending', 'accepted')).toBe(true)
    expect(canTransition('pending', 'corrected')).toBe(true)
    expect(canTransition('pending', 'rejected')).toBe(true)
  })

  it('allows any reviewed decision to change to another decision', () => {
    for (const from of ['accepted', 'corrected', 'rejected'] as ReviewStatus[]) {
      for (const to of ['accepted', 'corrected', 'rejected'] as ReviewStatus[]) {
        if (from === to) {
          expect(canTransition(from, to)).toBe(false)
        } else {
          expect(canTransition(from, to)).toBe(true)
        }
      }
    }
  })

  it('allows every reviewed decision to reopen', () => {
    for (const from of ['accepted', 'corrected', 'rejected'] as ReviewStatus[]) {
      expect(canTransition(from, 'pending')).toBe(true)
    }
  })

  it('does not allow pending -> pending', () => {
    expect(canTransition('pending', 'pending')).toBe(false)
  })
})

describe('validateReview', () => {
  it('accepts a plain accept', () => {
    const result = validateReview(finding(), { decision: 'accepted' })
    expect(result.ok).toBe(true)
    expect(result.errors).toEqual({})
  })

  it('rejects a transition the table does not allow', () => {
    const result = validateReview(finding({ review_status: 'accepted' }), {
      decision: 'accepted',
    })
    expect(result.ok).toBe(false)
    expect(result.errors.form).toBeTruthy()
  })

  it('requires a corrected state or summary', () => {
    const result = validateReview(finding(), { decision: 'corrected' })
    expect(result.ok).toBe(false)
    expect(result.errors.form).toMatch(/corrected state or a corrected summary/i)
  })

  it('accepts a state-only correction', () => {
    const result = validateReview(finding(), {
      decision: 'corrected',
      correctedState: CORRECT_STATE,
    })
    expect(result.ok).toBe(true)
  })

  it('accepts a summary-only correction', () => {
    const result = validateReview(finding(), {
      decision: 'corrected',
      correctedSummary: 'Only the wording was wrong.',
    })
    expect(result.ok).toBe(true)
  })

  it('accepts both a state and summary correction', () => {
    const result = validateReview(finding(), {
      decision: 'corrected',
      correctedState: 'unknown',
      correctedSummary: 'The removal is not evidenced.',
    })
    expect(result.ok).toBe(true)
  })

  it('refuses a correction that changes nothing', () => {
    const result = validateReview(finding(), {
      decision: 'corrected',
      correctedState: 'conflicting',
      correctedSummary: '  ARCH-001 claims Elasticsearch while later records show removal.  ',
    })
    expect(result.ok).toBe(false)
    expect(result.errors.form).toMatch(/different state|meaningful/i)
  })

  it('requires a reason when rejecting', () => {
    const result = validateReview(finding(), { decision: 'rejected' })
    expect(result.ok).toBe(false)
    expect(result.errors.reason).toBeTruthy()
  })

  it('accepts a reject with a valid reason', () => {
    for (const reason of REVIEW_REASONS) {
      const result = validateReview(finding(), { decision: 'rejected', reason: reason.value })
      expect(result.ok).toBe(true)
    }
  })

  it('caps the note at 500 characters', () => {
    const ok = validateReview(finding(), { decision: 'accepted', note: 'x'.repeat(500) })
    const tooLong = validateReview(finding(), { decision: 'accepted', note: 'x'.repeat(501) })
    expect(ok.ok).toBe(true)
    expect(tooLong.errors.note).toBeTruthy()
  })

  it('caps the corrected summary at 600 characters', () => {
    const ok = validateReview(finding(), {
      decision: 'corrected',
      correctedSummary: 'y'.repeat(600),
    })
    const tooLong = validateReview(finding(), {
      decision: 'corrected',
      correctedSummary: 'y'.repeat(601),
    })
    expect(ok.ok).toBe(true)
    expect(tooLong.errors.correctedSummary).toBeTruthy()
  })

  it('treats a blank note and blank summary as absent', () => {
    const result = validateReview(finding(), {
      decision: 'corrected',
      correctedState: 'unknown',
      correctedSummary: '   ',
    })
    expect(result.ok).toBe(true)
  })

  it('allows reopening without any extra fields', () => {
    const result = validateReview(finding({ review_status: 'accepted' }), {
      decision: 'pending',
    })
    expect(result.ok).toBe(true)
  })
})

describe('effective values', () => {
  it('uses the human state only for corrected findings', () => {
    expect(
      effectiveState(finding({ review_status: 'corrected', human_state: 'partial' })),
    ).toBe('partial')
    expect(
      effectiveState(finding({ review_status: 'accepted', human_state: 'partial' })),
    ).toBe('conflicting')
  })

  it('uses the human summary only for corrected findings', () => {
    expect(
      effectiveSummary(finding({ review_status: 'corrected', human_summary: 'Human copy' })),
    ).toBe('Human copy')
    expect(
      effectiveSummary(finding({ review_status: 'accepted', human_summary: 'Human copy' })),
    ).toBe('ARCH-001 claims Elasticsearch while later records show removal.')
  })
})

describe('optimistic update and rollback', () => {
  const before = snapshotReviewFields(finding({ review_status: 'pending' }))

  it('applies the accepted decision optimistically', () => {
    const fields = optimisticFields({ decision: 'accepted' }, 'user-1')
    expect(fields.review_status).toBe('accepted')
    expect(fields.needs_rereview).toBe(false)
    expect(fields.human_state).toBeNull()
    expect(fields.reviewed_by).toBe('user-1')
    expect(fields.reviewed_at).toBeTruthy()
  })

  it('stores the correction on a corrected decision', () => {
    const fields = optimisticFields(
      {
        decision: 'corrected',
        correctedState: 'partial',
        correctedSummary: '  Human wording.  ',
      },
      'user-1',
    )
    expect(fields.human_state).toBe('partial')
    expect(fields.human_summary).toBe('Human wording.')
  })

  it('clears the human fields on reopen', () => {
    const fields = optimisticFields({ decision: 'pending' }, 'user-1')
    expect(fields.human_state).toBeNull()
    expect(fields.human_summary).toBeNull()
    expect(fields.reviewed_at).toBeNull()
    expect(fields.reviewed_by).toBeNull()
  })

  it('rolls back to the snapshot on failure', () => {
    const optimistic = { ...finding(), ...optimisticFields({ decision: 'rejected', reason: 'other' }, 'user-1') }
    expect(optimistic.review_status).toBe('rejected')

    const rolledBack = restoreFields(optimistic, before)
    expect(rolledBack.review_status).toBe('pending')
    expect(rolledBack.reviewed_at).toBeNull()
    expect(rolledBack.human_state).toBeNull()
  })
})

describe('undoInput', () => {
  it('restores a previous acceptance', () => {
    expect(
      undoInput({ status: 'accepted', humanState: null, humanSummary: null }).decision,
    ).toBe('accepted')
  })

  it('restores a previous correction with its human values', () => {
    const input = undoInput({
      status: 'corrected',
      humanState: 'partial',
      humanSummary: 'Human wording.',
    })
    expect(input.decision).toBe('corrected')
    expect(input.correctedState).toBe('partial')
    expect(input.correctedSummary).toBe('Human wording.')
  })

  it('reopens when the previous correction has no values left', () => {
    expect(
      undoInput({ status: 'corrected', humanState: null, humanSummary: null }).decision,
    ).toBe('pending')
  })

  it('keeps a previous rejection valid by reusing its reason', () => {
    const input = undoInput({
      status: 'rejected',
      humanState: null,
      humanSummary: null,
      reason: 'already_fixed' as ReviewReason,
    })
    expect(input.decision).toBe('rejected')
    expect(input.reason).toBe('already_fixed')
  })

  it('falls back to "other" for a rejection without a reason', () => {
    const input = undoInput({
      status: 'rejected',
      humanState: null,
      humanSummary: null,
      reason: null,
    })
    expect(input.reason).toBe('other')
  })

  it('produces the meaning copy for every decision', () => {
    const statuses: ReviewStatus[] = ['pending', 'accepted', 'corrected', 'rejected']
    for (const status of statuses) {
      expect(REVIEW_MEANINGS[status].length).toBeGreaterThan(0)
    }
  })
})

describe('ReviewValidation type', () => {
  it('is the shape the API maps errors into', () => {
    const result: ReviewValidation = validateReview(finding(), { decision: 'rejected' })
    expect(Object.keys(result.errors)).toContain('reason')
  })
})
