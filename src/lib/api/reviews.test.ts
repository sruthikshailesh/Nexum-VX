import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Json } from '@/types/database'

const { rpcMock } = vi.hoisted(() => ({ rpcMock: vi.fn() }))

vi.mock('@/lib/supabase', () => ({
  requireSupabase: () => ({ rpc: rpcMock }),
}))

import {
  STALE_FINDING_MESSAGE,
  bulkReview,
  mapReviewError,
  parseReviewCounts,
  reviewFinding,
} from '@/lib/api/reviews'

function rpcError(message: string): { message: string; code: string } {
  return { message, code: 'P0001' }
}

beforeEach(() => {
  rpcMock.mockReset()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('mapReviewError', () => {
  it('maps a stale hash to the reload message', () => {
    const error = mapReviewError(rpcError('stale_finding'))
    expect(error.code).toBe('stale_finding')
    expect(error.message).toBe(STALE_FINDING_MESSAGE)
  })

  it('maps a required rejection reason to the reason field', () => {
    const error = mapReviewError(
      rpcError('invalid_review: Choose a reason for rejecting this finding.'),
    )
    expect(error.code).toBe('invalid_review')
    expect(error.field).toBe('reason')
    expect(error.message).toMatch(/choose a reason/i)
  })

  it('maps a corrected summary length failure to the summary field', () => {
    const error = mapReviewError(
      rpcError('invalid_review: The corrected summary must be 600 characters or fewer.'),
    )
    expect(error.field).toBe('correctedSummary')
  })

  it('maps a note length failure to the note field', () => {
    const error = mapReviewError(rpcError('invalid_review: The note must be 500 characters or fewer.'))
    expect(error.field).toBe('note')
  })

  it('maps a corrected state failure to the state field', () => {
    const error = mapReviewError(
      rpcError('invalid_review: Choose a different state or edit the summary.'),
    )
    expect(error.field).toBe('correctedState')
  })

  it('maps a permission failure', () => {
    const error = mapReviewError(
      rpcError('invalid_review: You are not allowed to review this finding.'),
    )
    expect(error.code).toBe('not_allowed')
  })

  it('keeps unknown failures readable', () => {
    const error = mapReviewError('Failed to fetch')
    expect(error.code).toBe('unknown')
    expect(error.message).toBe('Failed to fetch')
  })
})

describe('parseReviewCounts', () => {
  it('reads the DB jsonb shape', () => {
    const counts = parseReviewCounts({
      pending: 2,
      accepted: 1,
      corrected: 1,
      rejected: 2,
      needs_rereview: 1,
      total: 6,
    } as Json)
    expect(counts).toEqual({
      pending: 2,
      accepted: 1,
      corrected: 1,
      rejected: 2,
      needsRereview: 1,
      total: 6,
    })
  })

  it('falls back to zeroes for a missing value', () => {
    expect(parseReviewCounts(null)).toEqual({
      pending: 0,
      accepted: 0,
      corrected: 0,
      rejected: 0,
      needsRereview: 0,
      total: 0,
    })
  })
})

describe('reviewFinding', () => {
  it('sends the expected hash and parses the result', async () => {
    rpcMock.mockResolvedValue({
      data: {
        finding_id: 'f1',
        review_status: 'accepted',
        review_id: 'r1',
        needs_rereview: false,
      },
      error: null,
    })

    const result = await reviewFinding({
      findingId: 'f1',
      expectedHash: 'hash-1',
      input: { decision: 'accepted', note: 'Looks right' },
    })

    expect(result).toEqual({
      findingId: 'f1',
      reviewStatus: 'accepted',
      reviewId: 'r1',
      needsRereview: false,
    })
    expect(rpcMock).toHaveBeenCalledWith(
      'review_finding',
      expect.objectContaining({
        p_finding_id: 'f1',
        p_decision: 'accepted',
        p_expected_hash: 'hash-1',
        p_note: 'Looks right',
      }),
    )
  })

  it('throws a mapped ReviewError', async () => {
    rpcMock.mockResolvedValue({ data: null, error: rpcError('stale_finding') })

    await expect(
      reviewFinding({ findingId: 'f1', expectedHash: 'old', input: { decision: 'accepted' } }),
    ).rejects.toMatchObject({ code: 'stale_finding', message: STALE_FINDING_MESSAGE })
  })
})

describe('bulkReview', () => {
  it('continues after a failure and reports per finding', async () => {
    rpcMock
      .mockResolvedValueOnce({
        data: { finding_id: 'f1', review_status: 'accepted', review_id: 'r1' },
        error: null,
      })
      .mockResolvedValueOnce({ data: null, error: rpcError('stale_finding') })
      .mockResolvedValueOnce({
        data: { finding_id: 'f3', review_status: 'accepted', review_id: 'r3' },
        error: null,
      })

    const results = await bulkReview(
      [
        { id: 'f1', evidence_hash: 'h1' },
        { id: 'f2', evidence_hash: 'h2' },
        { id: 'f3', evidence_hash: 'h3' },
      ],
      { decision: 'accepted' },
    )

    expect(results.map((result) => result.ok)).toEqual([true, false, true])
    expect(results[1].error?.code).toBe('stale_finding')
    expect(rpcMock).toHaveBeenCalledTimes(3)
  })

  it('keeps the failure list rather than aborting', async () => {
    rpcMock.mockRejectedValue(new Error('network down'))

    const results = await bulkReview([{ id: 'f1', evidence_hash: null }], {
      decision: 'accepted',
    })

    expect(results[0].ok).toBe(false)
    expect(results[0].error?.code).toBe('unknown')
  })
})
