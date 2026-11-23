import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { Textarea } from '@/components/ui/Textarea'
import { EvidenceBadge } from '@/components/ui/EvidenceBadge'
import { evidenceStateOrder, evidenceStates } from '@/lib/evidence'
import {
  REVIEW_MEANINGS,
  REVIEW_REASONS,
  NOTE_MAX,
  SUMMARY_MAX,
  canTransition,
  isReviewReason,
  optimisticFields,
  snapshotReviewFields,
  undoInput,
  validateReview,
  type ReviewDecision,
  type ReviewFieldErrors,
  type ReviewFieldsSnapshot,
  type ReviewInput,
  type ReviewReason,
} from '@/lib/review'
import {
  mapReviewError,
  reviewFinding,
  type ReviewRecord,
} from '@/lib/api/reviews'
import type { EvidenceState, FindingRow } from '@/types/database'

interface ReviewFlowOptions {
  onOptimistic?: (findingId: string, fields: ReviewFieldsSnapshot) => void
  onRollback?: (findingId: string, snapshot: ReviewFieldsSnapshot) => void
  /** Called after the server confirms a review, so lists can refetch. */
  onChanged?: (findingId: string) => void
  onStale?: (findingId: string) => void
  /** Remembered so a keyboard shortcut can undo the last decision. */
  onCommitted?: (
    finding: FindingRow,
    snapshot: ReviewFieldsSnapshot,
    previous: ReviewRecord | null,
  ) => void
}

export interface ReviewFlow {
  mode: ReviewDecision | null
  target: FindingRow | null
  errors: ReviewFieldErrors
  busy: boolean
  note: string
  reason: ReviewReason | ''
  correctedState: EvidenceState
  correctedSummary: string
  setNote: (value: string) => void
  setReason: (value: ReviewReason | '') => void
  setCorrectedState: (value: EvidenceState) => void
  setCorrectedSummary: (value: string) => void
  open: (decision: ReviewDecision, finding: FindingRow) => void
  close: () => void
  submit: () => Promise<void>
  reopen: (finding: FindingRow) => Promise<void>
  undo: (
    finding: FindingRow,
    snapshot: ReviewFieldsSnapshot,
    previous?: ReviewRecord | null,
  ) => Promise<void>
}

export function useReviewFlow(options: ReviewFlowOptions = {}): ReviewFlow {
  const { user } = useAuth()
  const { toast } = useToast()

  const [mode, setMode] = useState<ReviewDecision | null>(null)
  const [target, setTarget] = useState<FindingRow | null>(null)
  const [errors, setErrors] = useState<ReviewFieldErrors>({})
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [reason, setReason] = useState<ReviewReason | ''>('')
  const [correctedState, setCorrectedState] = useState<EvidenceState>('unknown')
  const [correctedSummary, setCorrectedSummary] = useState('')

  const optionsRef = useRef(options)
  const runRef = useRef<
    | ((
        finding: FindingRow,
        input: ReviewInput,
        previous: ReviewRecord | null,
        fromStatus?: FindingRow['review_status'],
      ) => Promise<void>)
    | null
  >(null)

  useEffect(() => {
    optionsRef.current = options
  }, [options])

  const reset = useCallback(() => {
    setMode(null)
    setTarget(null)
    setErrors({})
    setBusy(false)
    setNote('')
    setReason('')
    setCorrectedSummary('')
  }, [])

  const open = useCallback(
    (decision: ReviewDecision, finding: FindingRow) => {
      if (!canTransition(finding.review_status, decision)) {
        toast({
          title: 'This finding is already reviewed',
          description: 'Reopen it before choosing another decision.',
          variant: 'error',
        })
        return
      }

      setMode(decision)
      setTarget(finding)
      setErrors({})
      setNote('')
      setReason('')
      setCorrectedState(finding.human_state ?? finding.state)
      setCorrectedSummary(finding.human_summary ?? '')
    },
    [toast],
  )

  const run = useCallback(
    async (
      finding: FindingRow,
      input: ReviewInput,
      previous: ReviewRecord | null,
      /** The status the user is looking at, which may be ahead of `finding`. */
      fromStatus?: FindingRow['review_status'],
    ) => {
      const current: FindingRow = fromStatus
        ? { ...finding, review_status: fromStatus }
        : finding
      const validation = validateReview(current, input)

      if (!validation.ok) {
        setErrors(validation.errors)
        return
      }

      const optimistic = optimisticFields(input, user?.id ?? '')
      const snapshot = snapshotReviewFields(finding)

      optionsRef.current.onOptimistic?.(finding.id, optimistic)
      setBusy(true)

      try {
        await reviewFinding({
          findingId: finding.id,
          input,
          expectedHash: finding.evidence_hash,
        })

        setBusy(false)
        setErrors({})
        setMode(null)
        setTarget(null)

        const verb =
          input.decision === 'pending'
            ? 'reopened'
            : input.decision === 'accepted'
              ? 'accepted'
              : input.decision === 'corrected'
                ? 'corrected'
                : 'rejected'

        toast({
          title: `Finding ${verb}`,
          description: REVIEW_MEANINGS[input.decision],
          variant: 'success',
          duration: 10_000,
          actions: [
            {
              label: 'Undo',
              onClick: () => {
                void (async () => {
                  const undo = undoInput({
                    status: snapshot.review_status,
                    humanState: snapshot.human_state,
                    humanSummary: snapshot.human_summary,
                    reason: previous?.reason ?? null,
                  })

                  await runRef.current?.(finding, undo, null, input.decision)
                })()
              },
            },
          ],
        })

        optionsRef.current.onCommitted?.(finding, snapshot, previous)
        optionsRef.current.onChanged?.(finding.id)
      } catch (error) {
        console.error('[review flow] review failed', error)
        optionsRef.current.onRollback?.(finding.id, snapshot)
        setBusy(false)

        const reviewError = mapReviewError(error)

        if (reviewError.code === 'stale_finding') {
          setMode(null)
          setTarget(null)
          optionsRef.current.onStale?.(finding.id)
          toast({
            title: 'Finding changed',
            description: reviewError.message,
            variant: 'error',
          })
          return
        }

        if (reviewError.field) {
          setErrors({ [reviewError.field]: reviewError.message })
        }
        toast({ title: 'Review not saved', description: reviewError.message, variant: 'error' })
      }
    },
    [toast, user?.id],
  )

  useEffect(() => {
    runRef.current = run
  }, [run])

  const submit = useCallback(async () => {
    if (!mode || !target) {
      return
    }

    const input: ReviewInput = {
      decision: mode,
      note: note || null,
      reason: mode === 'rejected' && isReviewReason(reason) ? reason : null,
      correctedState: mode === 'corrected' ? correctedState : null,
      correctedSummary: mode === 'corrected' ? correctedSummary || null : null,
    }

    await run(target, input, null)
  }, [mode, target, note, reason, correctedState, correctedSummary, run])

  const reopen = useCallback(
    async (finding: FindingRow) => {
      await run(finding, { decision: 'pending' }, null)
    },
    [run],
  )

  const undo = useCallback(
    async (finding: FindingRow, snapshot: ReviewFieldsSnapshot, previous?: ReviewRecord | null) => {
      const input = undoInput({
        status: snapshot.review_status,
        humanState: snapshot.human_state,
        humanSummary: snapshot.human_summary,
        reason: previous?.reason ?? null,
      })

      await run(finding, input, previous ?? null, finding.review_status)
    },
    [run],
  )

  return {
    mode,
    target,
    errors,
    busy,
    note,
    reason,
    correctedState,
    correctedSummary,
    setNote,
    setReason,
    setCorrectedState,
    setCorrectedSummary,
    open,
    close: reset,
    submit,
    reopen,
    undo,
  }
}

export function ReviewDialogs({ flow }: { flow: ReviewFlow }) {
  const finding = flow.target
  const mode = flow.mode
  const open = Boolean(finding && mode)

  const engineState = finding?.state ?? 'unknown'
  const summary = finding?.summary ?? ''
  const previewSummary = flow.correctedSummary.trim() || summary
  const meaning = mode ? REVIEW_MEANINGS[mode] : ''

  return (
    <>
      <Modal
        open={open && mode === 'accepted'}
        onClose={flow.close}
        title="Accept finding"
        description={finding?.title}
        size="sm"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={flow.close} disabled={flow.busy}>
              Cancel
            </Button>
            <Button size="sm" onClick={() => void flow.submit()} loading={flow.busy}>
              Accept
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-muted">{meaning}</p>
          <Textarea
            label="Note (optional)"
            value={flow.note}
            onChange={(event) => flow.setNote(event.target.value)}
            maxLength={NOTE_MAX}
            rows={2}
            error={flow.errors.note}
            hint={`${flow.note.length}/${NOTE_MAX}`}
          />
          {flow.errors.form && (
            <p className="text-xs text-evidence-conflicting">{flow.errors.form}</p>
          )}
        </div>
      </Modal>

      <Modal
        open={open && mode === 'corrected'}
        onClose={flow.close}
        title="Correct finding"
        description={finding?.title}
        size="lg"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={flow.close} disabled={flow.busy}>
              Cancel
            </Button>
            <Button size="sm" onClick={() => void flow.submit()} loading={flow.busy}>
              Save correction
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-muted">{meaning}</p>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="corrected-state" className="text-sm font-medium text-text">
                Corrected state
              </label>
              <select
                id="corrected-state"
                value={flow.correctedState}
                onChange={(event) =>
                  flow.setCorrectedState(event.target.value as EvidenceState)
                }
                className="h-10 rounded-lg border border-border bg-bg px-3 text-sm text-text focus:border-primary focus:outline-none"
              >
                {evidenceStateOrder.map((state) => (
                  <option key={state} value={state}>
                    {evidenceStates[state].label}
                    {state === engineState ? ' (engine state)' : ''}
                  </option>
                ))}
              </select>
              {flow.errors.correctedState && (
                <p className="text-xs text-evidence-conflicting">
                  {flow.errors.correctedState}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="corrected-note" className="text-sm font-medium text-text">
                Note (optional)
              </label>
              <input
                id="corrected-note"
                value={flow.note}
                onChange={(event) => flow.setNote(event.target.value)}
                maxLength={NOTE_MAX}
                className="h-10 rounded-lg border border-border bg-bg px-3 text-sm text-text focus:border-primary focus:outline-none"
                placeholder="Why this correction?"
              />
              <p className="text-xs text-muted">
                {flow.note.length}/{NOTE_MAX}
              </p>
            </div>
          </div>

          <div>
            <Textarea
              label="Corrected summary"
              value={flow.correctedSummary}
              onChange={(event) => flow.setCorrectedSummary(event.target.value)}
              maxLength={SUMMARY_MAX}
              rows={4}
              placeholder={summary}
              hint={`${flow.correctedSummary.length}/${SUMMARY_MAX}`}
              error={flow.errors.correctedSummary}
            />
            {flow.errors.form && (
              <p className="mt-1 text-xs text-evidence-conflicting">{flow.errors.form}</p>
            )}
          </div>

          <div className="space-y-2 rounded-lg border border-primary-border bg-primary-soft p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-primary">
              Preview
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <EvidenceBadge state={flow.correctedState} />
              <span className="text-xs text-muted">
                {finding?.review_status === 'pending' ? 'Pending' : finding?.review_status} →
                Corrected
              </span>
            </div>
            <p className="text-sm text-text">{finding?.title}</p>
            <p className="text-sm text-muted">{previewSummary}</p>
          </div>
        </div>
      </Modal>

      <Modal
        open={open && mode === 'rejected'}
        onClose={flow.close}
        title="Reject finding"
        description={finding?.title}
        size="md"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={flow.close} disabled={flow.busy}>
              Cancel
            </Button>
            <Button size="sm" onClick={() => void flow.submit()} loading={flow.busy}>
              Reject finding
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-muted">{meaning}</p>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="reject-reason" className="text-sm font-medium text-text">
              Reason
            </label>
            <select
              id="reject-reason"
              value={flow.reason}
              onChange={(event) =>
                flow.setReason(event.target.value as ReviewReason | '')
              }
              aria-invalid={flow.errors.reason ? true : undefined}
              className="h-10 rounded-lg border border-border bg-bg px-3 text-sm text-text focus:border-primary focus:outline-none"
            >
              <option value="">Choose a reason</option>
              {REVIEW_REASONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {flow.errors.reason && (
              <p className="text-xs text-evidence-conflicting">{flow.errors.reason}</p>
            )}
          </div>

          <Textarea
            label="Note (optional)"
            value={flow.note}
            onChange={(event) => flow.setNote(event.target.value)}
            maxLength={NOTE_MAX}
            rows={2}
            error={flow.errors.note}
            hint={`${flow.note.length}/${NOTE_MAX}`}
          />
          {flow.errors.form && (
            <p className="text-xs text-evidence-conflicting">{flow.errors.form}</p>
          )}
        </div>
      </Modal>
    </>
  )
}
