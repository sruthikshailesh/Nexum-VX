import { describe, expect, it } from 'vitest'
import {
  mapDecisionError,
  parseDecisionCounts,
  decisionCardCounts,
  emptyDecisionCounts,
  validateManualDecision,
  detectionMessage,
} from '@/lib/api/decisions'

describe('decisions api helpers', () => {
  it('parses counts from a json value', () => {
    const counts = parseDecisionCounts({
      candidates: 2,
      accepted: 3,
      open_accepted: 1,
      open_candidates: 1,
      rejected: 0,
      superseded: 1,
      code_recorded: 2,
      last_detected_at: '2026-01-01T00:00:00.000Z',
    })
    expect(counts).toEqual({
      candidates: 2,
      accepted: 3,
      openAccepted: 1,
      openCandidates: 1,
      rejected: 0,
      superseded: 1,
      codeRecorded: 2,
      lastDetectedAt: '2026-01-01T00:00:00.000Z',
    })
  })

  it('handles missing counts', () => {
    expect(parseDecisionCounts(null)).toEqual(emptyDecisionCounts())
  })

  it('computes card counts', () => {
    const counts = parseDecisionCounts({
      candidates: 2,
      accepted: 3,
      open_accepted: 1,
      open_candidates: 1,
      rejected: 0,
      superseded: 0,
      code_recorded: 2,
      last_detected_at: null,
    })
    expect(decisionCardCounts(counts)).toEqual({
      identified: 3,
      confirmed: 2,
      open: 2,
      codeRecorded: 2,
    })
  })

  it('maps invalid_transition errors', () => {
    const error = mapDecisionError(new Error('invalid_transition: nope'))
    expect(error.code).toBe('invalid_transition')
  })

  it('maps invalid_decision not allowed', () => {
    const error = mapDecisionError(new Error('invalid_decision: not allowed'))
    expect(error.code).toBe('not_allowed')
  })

  it('maps not found', () => {
    const error = mapDecisionError(new Error('not found'))
    expect(error.code).toBe('not_found')
  })

  it('validates manual decisions', () => {
    expect(validateManualDecision({ kind: 'decided', title: '' })).toBe(
      'A decision needs a title.',
    )
    expect(validateManualDecision({ kind: 'decided', title: 'x'.repeat(201) })).toBe(
      'A title must be 200 characters or fewer.',
    )
    expect(validateManualDecision({ kind: 'decided', title: 'ok', summary: 'x'.repeat(1001) })).toBe(
      'A summary must be 1000 characters or fewer.',
    )
    expect(validateManualDecision({ kind: 'decided', title: 'ok', rationale: 'x'.repeat(1001) })).toBe(
      'A rationale must be 1000 characters or fewer.',
    )
    expect(validateManualDecision({ kind: 'decided', title: 'ok' })).toBeNull()
  })

  it('builds detection message', () => {
    expect(detectionMessage({ found: 2, created: 1, updated: 1 })).toBe(
      'Found 2 decisions (1 new) 1 updated',
    )
  })
})
