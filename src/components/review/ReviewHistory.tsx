import { Badge } from '@/components/ui/Badge'
import { EvidenceBadge } from '@/components/ui/EvidenceBadge'
import { reviewReasonLabel, type ReviewRecord } from '@/lib/api/reviews'
import { formatRelativeTime } from '@/lib/format'
import { reviewStatusLabels, reviewStatusVariants } from '@/lib/findings'

interface ReviewHistoryProps {
  reviews: ReviewRecord[]
  /** The finding's current hash, to flag reviews taken against older evidence. */
  currentHash: string | null
}

export function ReviewHistory({ reviews, currentHash }: ReviewHistoryProps) {
  if (reviews.length === 0) {
    return <p className="text-sm text-muted">No reviews yet. The first decision will appear here.</p>
  }

  return (
    <ol className="relative space-y-5 border-l border-border pl-4" aria-label="Review history">
      {reviews.map((review) => {
        const evidenceChanged =
          review.evidence_hash != null && review.evidence_hash !== currentHash

        return (
          <li key={review.id} className="relative">
            <span
              aria-hidden
              className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full border border-bg bg-primary"
            />
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={reviewStatusVariants[review.decision]}>
                {review.decision === 'pending' ? 'Reopened' : reviewStatusLabels[review.decision]}
              </Badge>
              <span className="text-xs text-muted">
                {review.reviewerName} · {formatRelativeTime(review.created_at)}
              </span>
              {evidenceChanged && (
                <Badge variant="accent">Evidence changed since this review</Badge>
              )}
            </div>

            {review.decision === 'corrected' && (
              <div className="mt-2 space-y-1.5 rounded-lg border border-border bg-surface-2 p-3">
                {review.corrected_state && <EvidenceBadge state={review.corrected_state} />}
                {review.corrected_summary && (
                  <p className="text-sm text-text">{review.corrected_summary}</p>
                )}
              </div>
            )}

            {review.reason && (
              <p className="mt-1.5 text-xs text-muted">
                Reason: <span className="text-text">{reviewReasonLabel(review.reason)}</span>
              </p>
            )}

            {review.note && (
              <p className="mt-1.5 whitespace-pre-wrap text-sm text-muted">{review.note}</p>
            )}
          </li>
        )
      })}
    </ol>
  )
}
