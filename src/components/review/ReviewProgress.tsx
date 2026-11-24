import { cn } from '@/lib/utils'
import type { ReviewCounts } from '@/lib/api/reviews'

export function reviewedTotal(counts: ReviewCounts): number {
  return counts.accepted + counts.corrected + counts.rejected
}

interface ReviewProgressProps {
  counts: ReviewCounts
  className?: string
}

/** "4 of 6 reviewed" plus a purple progress bar. */
export function ReviewProgress({ counts, className }: ReviewProgressProps) {
  const reviewed = reviewedTotal(counts)
  const total = counts.total
  const percent = total > 0 ? Math.round((reviewed / total) * 100) : 0

  return (
    <div className={cn('space-y-2', className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-medium tabular text-text">
          {reviewed} of {total} reviewed
        </p>
        <p className="text-xs tabular text-muted">
          {counts.pending === 0 && total > 0
            ? 'Every finding is reviewed.'
            : `${counts.pending} pending`}
          {counts.needsRereview > 0 ? ` · ${counts.needsRereview} needs re-review` : ''}
        </p>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-surface-2"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={reviewed}
        aria-label={`Review progress: ${reviewed} of ${total} reviewed`}
      >
        <div
          className="motion-grow h-full rounded-full bg-primary"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  )
}

export type ReviewFilter = 'all' | 'pending' | 'accepted' | 'corrected' | 'rejected' | 'needs_rereview'

interface ReviewFilterChipsProps {
  counts: ReviewCounts
  active: ReviewFilter
  onChange: (filter: ReviewFilter) => void
}

const CHIPS: Array<{ key: ReviewFilter; label: string; count: (counts: ReviewCounts) => number }> = [
  { key: 'pending', label: 'Pending', count: (counts) => counts.pending },
  { key: 'accepted', label: 'Accepted', count: (counts) => counts.accepted },
  { key: 'corrected', label: 'Corrected', count: (counts) => counts.corrected },
  { key: 'rejected', label: 'Rejected', count: (counts) => counts.rejected },
  { key: 'needs_rereview', label: 'Needs re-review', count: (counts) => counts.needsRereview },
  { key: 'all', label: 'All', count: (counts) => counts.total },
]

export function ReviewFilterChips({ counts, active, onChange }: ReviewFilterChipsProps) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by review status">
      {CHIPS.map((chip) => {
        const selected = active === chip.key

        return (
          <button
            key={chip.key}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(chip.key)}
            className={cn(
              'rounded-full border px-3 py-1 text-xs transition-colors',
              selected
                ? 'border-primary bg-primary-fill text-primary ring-1 ring-gold-border'
                : 'border-border text-muted hover:border-primary-border hover:text-text',
            )}
          >
            {chip.label} ({chip.count(counts)})
          </button>
        )
      })}
    </div>
  )
}

/** Counts for a loaded list, used where review_counts() is not needed. */
export function countsFromFindings(
  findings: Array<{
    review_status: string
    needs_rereview: boolean
  }>,
): ReviewCounts {
  const counts: ReviewCounts = {
    pending: 0,
    accepted: 0,
    corrected: 0,
    rejected: 0,
    needsRereview: 0,
    total: findings.length,
  }

  for (const finding of findings) {
    if (
      finding.review_status === 'pending' ||
      finding.review_status === 'accepted' ||
      finding.review_status === 'corrected' ||
      finding.review_status === 'rejected'
    ) {
      counts[finding.review_status] += 1
    }
    if (finding.needs_rereview) {
      counts.needsRereview += 1
    }
  }

  return counts
}
