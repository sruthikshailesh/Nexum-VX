import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Keyboard, SearchCheck } from 'lucide-react'
import { FindingCard } from '@/components/nexum/FindingCard'
import { ReviewDialogs, useReviewFlow } from '@/components/review/ReviewFlow'
import {
  ReviewFilterChips,
  ReviewProgress,
  countsFromFindings,
  type ReviewFilter,
} from '@/components/review/ReviewProgress'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { Modal } from '@/components/ui/Modal'
import { Skeleton } from '@/components/ui/Skeleton'
import { Textarea } from '@/components/ui/Textarea'
import { useToast } from '@/hooks/useToast'
import { bulkReview, mapReviewError, type ReviewRecord } from '@/lib/api/reviews'
import type { FindingWithEvidence } from '@/lib/api/analysis'
import { evidenceStateOrder, evidenceStates } from '@/lib/evidence'
import { findingTypeLabels } from '@/lib/findings'
import { staggerStyle } from '@/lib/motion'
import { triggerSparkles } from '@/lib/sparkle'
import { cn } from '@/lib/utils'
import {
  NOTE_MAX,
  REVIEW_REASONS,
  isReviewReason,
  type ReviewDecision,
  type ReviewFieldsSnapshot,
  type ReviewInput,
  type ReviewReason,
} from '@/lib/review'
import type { EvidenceState, FindingRow, FindingType } from '@/types/database'

const STATE_ORDER: Record<EvidenceState, number> = {
  conflicting: 0,
  unknown: 1,
  partial: 2,
  verified: 3,
}

function compareFindings(a: FindingWithEvidence, b: FindingWithEvidence): number {
  const byState = STATE_ORDER[a.finding.state] - STATE_ORDER[b.finding.state]
  return byState !== 0 ? byState : a.finding.title.localeCompare(b.finding.title)
}

interface ReviewQueueProps {
  items: FindingWithEvidence[]
  loading: boolean
  error: string | null
  reviews: Map<string, ReviewRecord>
  onRetry: () => void
  /** Reload the list and any summary after a successful review. */
  onChanged: () => void
  onStale: (findingId: string) => void
  onOpenDetail: (findingId: string) => void
  onOpenRef?: (refId: string) => void
  showShortcuts?: boolean
  header?: ReactNode
}

export function ReviewQueue({
  items,
  loading,
  error,
  reviews,
  onRetry,
  onChanged,
  onStale,
  onOpenDetail,
  onOpenRef,
  showShortcuts = false,
  header,
}: ReviewQueueProps) {
  const { toast } = useToast()

  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('pending')
  const [stateFilter, setStateFilter] = useState<EvidenceState | 'all'>('all')
  const [typeFilter, setTypeFilter] = useState<FindingType | 'all'>('all')
  const [selection, setSelection] = useState<Set<string>>(new Set())
  const [overrides, setOverrides] = useState<Record<string, ReviewFieldsSnapshot>>({})
  const [focusedId, setFocusedId] = useState<string | null>(null)
  const [helpOpen, setHelpOpen] = useState(false)
  const [pulseId, setPulseId] = useState<string | null>(null)
  const [leavingIds, setLeavingIds] = useState<Set<string>>(new Set())

  const [bulkDecision, setBulkDecision] = useState<'accepted' | 'rejected' | null>(null)
  const [bulkNote, setBulkNote] = useState('')
  const [bulkReason, setBulkReason] = useState<ReviewReason | ''>('')
  const [bulkBusy, setBulkBusy] = useState(false)
  const [bulkError, setBulkError] = useState<string | null>(null)

  const lastActionRef = useRef<{
    finding: FindingRow
    snapshot: ReviewFieldsSnapshot
    previous: ReviewRecord | null
  } | null>(null)
  const motionTimers = useRef<number[]>([])

  // Never leave a motion timer running after the queue unmounts.
  useEffect(() => {
    const timers = motionTimers.current
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer))
      timers.length = 0
    }
  }, [])

  const onOptimistic = useCallback((findingId: string, fields: ReviewFieldsSnapshot) => {
    setOverrides((current) => ({ ...current, [findingId]: fields }))
  }, [])

  const onRollback = useCallback((findingId: string) => {
    setOverrides((current) => {
      const next = { ...current }
      delete next[findingId]
      return next
    })
  }, [])

  const flow = useReviewFlow({
    onOptimistic,
    onRollback,
    onChanged,
    onStale,
    onCommitted: (finding, snapshot, previous) => {
      lastActionRef.current = { finding, snapshot, previous }
      // A short success pulse, then a smooth collapse for a rejected card
      // that the pending filter is about to remove.
      setPulseId(finding.id)
      motionTimers.current.push(
        window.setTimeout(
          () => setPulseId((current) => (current === finding.id ? null : current)),
          640,
        ),
      )

      // All findings reviewed: a short gold burst at the success moment.
      const stillPending = items.filter(
        (item) =>
          item.finding.id !== finding.id &&
          !item.finding.resolved_at &&
          item.finding.review_status === 'pending',
      ).length

      if (snapshot.review_status !== 'pending' && stillPending === 0) {
        triggerSparkles()
      }

      if (snapshot.review_status === 'rejected' && reviewFilter === 'pending') {
        setLeavingIds((current) => new Set(current).add(finding.id))
        motionTimers.current.push(
          window.setTimeout(() => {
            setLeavingIds((current) => {
              const next = new Set(current)
              next.delete(finding.id)
              return next
            })
          }, 300),
        )
      }
    },
  })

  const merged = useMemo(
    () =>
      items.map((item) => {
        const patch = overrides[item.finding.id]

        return patch ? { ...item, finding: { ...item.finding, ...patch } } : item
      }),
    [items, overrides],
  )

  const counts = useMemo(
    () => countsFromFindings(merged.map((item) => item.finding)),
    [merged],
  )

  const visible = useMemo(
    () =>
      merged
        .filter((item) => {
          const finding = item.finding

          if (reviewFilter === 'all') return true
          if (reviewFilter === 'needs_rereview') return finding.needs_rereview
          return finding.review_status === reviewFilter
        })
        .filter((item) => (stateFilter === 'all' ? true : item.finding.state === stateFilter))
        .filter((item) => (typeFilter === 'all' ? true : item.finding.type === typeFilter))
        .sort(compareFindings),
    [merged, reviewFilter, stateFilter, typeFilter],
  )

  // A rejected card stays mounted for the length of its collapse animation.
  const displayed = useMemo(() => {
    if (leavingIds.size === 0) return visible
    const extra = merged.filter(
      (item) =>
        leavingIds.has(item.finding.id) &&
        !visible.some((entry) => entry.finding.id === item.finding.id),
    )
    return extra.length === 0 ? visible : [...visible, ...extra].sort(compareFindings)
  }, [visible, merged, leavingIds])

  const focused = visible.find((item) => item.finding.id === focusedId) ?? null

  const goUndo = useCallback(
    (
      finding: FindingRow,
      snapshot: ReviewFieldsSnapshot,
      previous: ReviewRecord | null,
    ) => {
      void flow.undo(finding, snapshot, previous)
    },
    [flow],
  )

  const toggleSelection = useCallback((findingId: string) => {
    setSelection((current) => {
      const next = new Set(current)
      if (next.has(findingId)) next.delete(findingId)
      else next.add(findingId)
      return next
    })
  }, [])

  const selectedItems = merged.filter((item) => selection.has(item.finding.id))
  const selectedIds = selectedItems.map((item) => item.finding.id)

  const clearSelection = useCallback(() => setSelection(new Set()), [])

  const handleBulk = useCallback(async () => {
    if (!bulkDecision || selectedIds.length === 0) {
      return
    }

    const note = bulkNote.trim()
    const reason =
      bulkDecision === 'rejected' && isReviewReason(bulkReason) ? bulkReason : null

    if (note.length > NOTE_MAX) {
      setBulkError(`Keep the note to ${NOTE_MAX} characters or fewer.`)
      return
    }

    if (bulkDecision === 'rejected' && !reason) {
      setBulkError('Choose a reason for rejecting these findings.')
      return
    }

    const input: ReviewInput = {
      decision: bulkDecision,
      note: note || null,
      reason,
    }

    setBulkBusy(true)
    setBulkError(null)

    try {
      const results = await bulkReview(
        selectedItems.map((item) => ({
          id: item.finding.id,
          evidence_hash: item.finding.evidence_hash,
        })),
        input,
      )

      const failed = results.filter((result) => !result.ok)
      const succeeded = results.length - failed.length

      setSelection(new Set(failed.map((result) => result.findingId)))
      setBulkDecision(null)
      setBulkNote('')
      setBulkReason('')
      onChanged()

      if (failed.length === 0) {
        toast({
          title: `${succeeded} ${succeeded === 1 ? 'finding' : 'findings'} ${bulkDecision === 'accepted' ? 'accepted' : 'rejected'}`,
          variant: 'success',
        })
      } else {
        const stale = failed.some((result) => result.error?.code === 'stale_finding')

        toast({
          title: `${succeeded} saved, ${failed.length} not saved`,
          description: stale
            ? 'Some findings changed since you opened them. Reload and try again.'
            : (failed[0].error?.message ?? 'Try again.'),
          variant: 'error',
          duration: 10_000,
        })
      }
    } catch (error) {
      console.error('[review queue] bulk review failed', error)
      setBulkError(mapReviewError(error).message)
    } finally {
      setBulkBusy(false)
    }
  }, [bulkDecision, selectedIds.length, bulkNote, bulkReason, selectedItems, onChanged, toast])

  // Keyboard: a accept, c correct, r reject, u undo/reopen, j/k move.
  useEffect(() => {
    if (!showShortcuts) {
      return
    }

    const handler = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return
      }

      const target = event.target as HTMLElement | null

      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }

      if (helpOpen || flow.mode || bulkDecision) {
        return
      }

      const key = event.key.toLowerCase()

      if (key === 'j' || key === 'k') {
        event.preventDefault()

        if (visible.length === 0) return

        const index = visible.findIndex((item) => item.finding.id === focusedId)
        const nextIndex =
          key === 'j'
            ? index < 0
              ? 0
              : Math.min(index + 1, visible.length - 1)
            : index < 0
              ? visible.length - 1
              : Math.max(index - 1, 0)

        setFocusedId(visible[nextIndex].finding.id)
        return
      }

      if (!focused) {
        return
      }

      const decision: ReviewDecision | null =
        key === 'a' ? 'accepted' : key === 'c' ? 'corrected' : key === 'r' ? 'rejected' : null

      if (decision) {
        event.preventDefault()
        flow.open(decision, focused.finding)
        return
      }

      if (key === 'u') {
        event.preventDefault()

        const last = lastActionRef.current

        if (last) {
          goUndo(last.finding, last.snapshot, last.previous)
          lastActionRef.current = null
          return
        }

        if (focused.finding.review_status !== 'pending') {
          void flow.reopen(focused.finding)
        }
      }
    }

    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [showShortcuts, helpOpen, flow, bulkDecision, visible, focused, focusedId, goUndo])

  if (error) {
    return <ErrorState message={error} onRetry={onRetry} />
  }

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
      </div>
    )
  }

  const clearFilters = () => {
    setStateFilter('all')
    setTypeFilter('all')
    setReviewFilter('all')
  }

  return (
    <div className="space-y-5">
      {header}

      <div className="space-y-3 rounded-xl border border-border bg-surface p-4">
        <ReviewProgress counts={counts} />
        <ReviewFilterChips
          counts={counts}
          active={reviewFilter}
          onChange={(filter) => {
            setReviewFilter(filter)
            setFocusedId(null)
            setSelection(new Set())
          }}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          value={stateFilter}
          onChange={(event) => {
            setStateFilter(event.target.value as EvidenceState | 'all')
            setSelection(new Set())
          }}
          aria-label="Filter findings by state"
          className="h-9 rounded-lg border border-border-field bg-bg px-2.5 text-sm text-text focus:border-primary focus:outline-none"
        >
          <option value="all">All states</option>
          {evidenceStateOrder.map((state) => (
            <option key={state} value={state}>
              {evidenceStates[state].label}
            </option>
          ))}
        </select>

        <select
          value={typeFilter}
          onChange={(event) => {
            setTypeFilter(event.target.value as FindingType | 'all')
            setSelection(new Set())
          }}
          aria-label="Filter findings by type"
          className="h-9 rounded-lg border border-border-field bg-bg px-2.5 text-sm text-text focus:border-primary focus:outline-none"
        >
          <option value="all">All types</option>
          {(Object.keys(findingTypeLabels) as FindingType[]).map((type) => (
            <option key={type} value={type}>
              {findingTypeLabels[type]}
            </option>
          ))}
        </select>

        <span className="text-xs tabular text-muted">
          {visible.length} of {merged.length} findings
        </span>

        {showShortcuts && (
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs text-muted transition-colors hover:border-primary-border hover:text-text"
          >
            <Keyboard aria-hidden className="h-3.5 w-3.5" />
            Shortcuts
          </button>
        )}
      </div>

      {displayed.length === 0 ? (
        merged.length === 0 ? (
          <EmptyState
            icon={SearchCheck}
            illustration="findings"
            title="No findings yet"
            description="Run analysis to compare your records."
          />
        ) : reviewFilter === 'pending' ? (
          <EmptyState
            icon={SearchCheck}
            illustration="clean"
            title="Nothing to review"
            description="Every finding has a decision. Revisit them any time."
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setReviewFilter(counts.accepted > 0 ? 'accepted' : 'all')}
              >
                View accepted
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={SearchCheck}
            illustration="search"
            title="No findings match these filters"
            description="Clear the filters to see everything analysis found."
            action={
              <Button variant="secondary" size="sm" onClick={clearFilters}>
                Clear filters
              </Button>
            }
          />
        )
      ) : (
        <ul className="motion-stagger space-y-4">
          {displayed.map((item, index) => {
            const finding = item.finding
            const selectable = finding.review_status === 'pending'

            return (
              <li
                key={finding.id}
                style={staggerStyle(index)}
                className={cn(leavingIds.has(finding.id) && 'motion-collapse')}
              >
                <div
                  role="link"
                  tabIndex={0}
                  aria-label={`Open finding: ${finding.title}`}
                  onClick={() => onOpenDetail(finding.id)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      onOpenDetail(finding.id)
                    }
                  }}
                  className="cursor-pointer"
                >
                  <FindingCard
                    finding={finding}
                    trail={item.evidence.map((node) => ({
                      label: node.label,
                      refId: node.refId,
                      excerpt: node.excerpt ?? undefined,
                      stance: node.stance,
                    }))}
                    reviewerName={reviews.get(finding.id)?.reviewerName}
                    previousReview={reviews.get(finding.id) ?? null}
                    onOpen={onOpenRef}
                    onAction={(decision, target) => flow.open(decision, target)}
                    onReopen={(target) => void flow.reopen(target)}
                    showShortcuts={showShortcuts}
                    selected={focusedId === finding.id || selection.has(finding.id)}
                    selectable={selectable}
                    onToggleSelect={() => toggleSelection(finding.id)}
                    pulse={pulseId === finding.id}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {selection.size > 0 && (
        <div className="sticky bottom-4 z-sticky flex flex-wrap items-center gap-3 rounded-xl border border-primary-border bg-surface-2 px-4 py-3 shadow-glow-primary">
          <Badge variant="primary">{selection.size} selected</Badge>
          <span className="text-sm text-text">Review in one pass</span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              onClick={() => {
                setBulkError(null)
                setBulkDecision('accepted')
              }}
            >
              Accept
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setBulkError(null)
                setBulkDecision('rejected')
              }}
            >
              Reject
            </Button>
            <Button size="sm" variant="ghost" onClick={clearSelection}>
              Clear
            </Button>
          </div>
        </div>
      )}

      <ReviewDialogs flow={flow} />

      <BulkReviewDialog
        decision={bulkDecision}
        note={bulkNote}
        reason={bulkReason}
        error={bulkError}
        busy={bulkBusy}
        count={selection.size}
        onNote={setBulkNote}
        onReason={setBulkReason}
        onClose={() => setBulkDecision(null)}
        onSubmit={() => void handleBulk()}
      />

      <Modal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="Keyboard shortcuts"
        description="On the findings list. Shortcuts are ignored while typing."
        size="sm"
        footer={
          <Button size="sm" variant="secondary" onClick={() => setHelpOpen(false)}>
            Close
          </Button>
        }
      >
        <ul className="space-y-2 text-sm">
          <Shortcut keys="J / K" label="Move to the next or previous finding" />
          <Shortcut keys="A" label="Accept the selected finding" />
          <Shortcut keys="C" label="Correct the selected finding" />
          <Shortcut keys="R" label="Reject the selected finding" />
          <Shortcut keys="U" label="Undo the last decision, or reopen the selected finding" />
          <Shortcut keys="⌘K / Ctrl+K" label="Open the command palette" />
        </ul>
      </Modal>
    </div>
  )
}

function Shortcut({ keys, label }: { keys: string; label: string }) {
  return (
    <li className="flex items-start gap-3">
      <kbd className="min-w-16 shrink-0 rounded border border-border bg-bg px-2 py-1 text-center font-mono text-fine text-muted">
        {keys}
      </kbd>
      <span className="text-muted">{label}</span>
    </li>
  )
}

interface BulkReviewDialogProps {
  decision: 'accepted' | 'rejected' | null
  note: string
  reason: ReviewReason | ''
  error: string | null
  busy: boolean
  count: number
  onNote: (value: string) => void
  onReason: (value: ReviewReason | '') => void
  onClose: () => void
  onSubmit: () => void
}

function BulkReviewDialog({
  decision,
  note,
  reason,
  error,
  busy,
  count,
  onNote,
  onReason,
  onClose,
  onSubmit,
}: BulkReviewDialogProps) {
  const rejecting = decision === 'rejected'

  return (
    <Modal
      open={decision !== null}
      onClose={onClose}
      title={rejecting ? `Reject ${count} findings` : `Accept ${count} findings`}
      description={
        rejecting
          ? 'A reason applies to every finding in this batch.'
          : 'Accepted findings can be used in outputs.'
      }
      size="md"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button size="sm" onClick={onSubmit} loading={busy} disabled={count === 0}>
            {rejecting ? 'Reject findings' : 'Accept findings'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {rejecting && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="bulk-reason" className="text-sm font-medium text-text">
              Reason
            </label>
            <select
              id="bulk-reason"
              value={reason}
              onChange={(event) => onReason(event.target.value as ReviewReason | '')}
              className="h-10 rounded-lg border border-border bg-bg px-3 text-sm text-text focus:border-primary focus:outline-none"
            >
              <option value="">Choose a reason</option>
              {REVIEW_REASONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        )}

        <Textarea
          label="Note (optional)"
          value={note}
          onChange={(event) => onNote(event.target.value)}
          maxLength={NOTE_MAX}
          rows={2}
          hint={`${note.length}/${NOTE_MAX}`}
        />

        {error && <p className="text-xs text-evidence-conflicting">{error}</p>}
      </div>
    </Modal>
  )
}

