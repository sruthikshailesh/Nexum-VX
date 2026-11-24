import { Badge } from '@/components/ui/Badge'
import { Pin } from 'lucide-react'
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/Card'
import { EvidenceBadge } from '@/components/ui/EvidenceBadge'
import { EvidenceTrail, type EvidenceNode } from '@/components/nexum/EvidenceTrail'
import { ReviewControls } from '@/components/review/ReviewControls'
import { reviewReasonLabel, type ReviewRecord } from '@/lib/api/reviews'
import { effectiveState, effectiveSummary, type ReviewDecision } from '@/lib/review'
import { findingTypeLabels, reviewStatusLabels, reviewStatusVariants } from '@/lib/findings'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { useWorkspace } from '@/hooks/useWorkspace'
import { addPin } from '@/lib/sidebar/pins'
import { formatRelativeTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { FindingRow } from '@/types/database'

interface FindingCardProps {
  finding: FindingRow
  trail: EvidenceNode[]
  reviewerName?: string | null
  /** Latest review for this finding, used for the "Previously …" hint. */
  previousReview?: ReviewRecord | null
  onOpen?: (refId: string) => void
  onAction?: (decision: ReviewDecision, finding: FindingRow) => void
  onReopen?: (finding: FindingRow) => void
  showShortcuts?: boolean
  selected?: boolean
  selectable?: boolean
  onToggleSelect?: () => void
  /** Short success pulse after a decision is committed. */
  pulse?: boolean
}

export function FindingCard({
  finding,
  trail,
  reviewerName,
  previousReview,
  onOpen,
  onAction,
  onReopen,
  showShortcuts = false,
  selected = false,
  selectable = false,
  onToggleSelect,
  pulse = false,
}: FindingCardProps) {
  const { user } = useAuth()
  const { workspace } = useWorkspace()
  const { toast } = useToast()
  const reviewed = finding.review_status !== 'pending'
  const corrected = finding.review_status === 'corrected'
  const rejected = finding.review_status === 'rejected'
  const state = effectiveState(finding)
  const summary = effectiveSummary(finding) ?? ''
  const humanSummary = finding.human_summary?.trim() ?? ''

  const reviewMeta = reviewed && finding.reviewed_at
    ? `${reviewStatusLabels[finding.review_status]} by ${reviewerName ?? 'Workspace member'} · ${formatRelativeTime(finding.reviewed_at)}`
    : null

  const previousMeta =
    finding.needs_rereview && previousReview
      ? `Previously ${previousReview.decision === 'pending' ? 'reopened' : reviewStatusLabels[previousReview.decision].toLowerCase()} on ${formatRelativeTime(previousReview.created_at)}`
      : null

  const stop = (event: { stopPropagation: () => void }) => event.stopPropagation()

  const body = (
    <>
      <EvidenceTrail nodes={trail} onOpen={onOpen} />

      {corrected && (
        <div className="space-y-2 rounded-lg border border-primary-border bg-primary-fill p-3">
          <p className="text-micro font-semibold uppercase tracking-wider text-primary">
            Your correction
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <EvidenceBadge state={state} />
            {finding.human_state && (
              <span className="text-fine text-muted">
                Engine said {finding.state}
              </span>
            )}
          </div>
          {humanSummary && <p className="text-sm text-text">{humanSummary}</p>}
        </div>
      )}

      {corrected && (
        <details className="rounded-lg border border-border bg-bg p-3" onClick={stop}>
          <summary className="cursor-pointer text-xs font-medium text-muted">
            Original finding
          </summary>
          <div className="mt-2 space-y-1.5">
            <EvidenceBadge state={finding.state} />
            <p className="text-sm text-muted">{finding.summary}</p>
          </div>
        </details>
      )}

      <div className="rounded-lg border border-border border-l-2 border-l-primary bg-bg p-3">
        <p className="text-micro font-medium uppercase tracking-wider text-primary">
          Recommended action
        </p>
        <p className="mt-1 text-sm text-text">{finding.recommended_action || 'None recorded.'}</p>
      </div>
    </>
  )

  return (
    <Card
      className={cn(
        'transition-shadow',
        selected && 'ring-2 ring-primary ring-offset-2 ring-offset-bg',
        rejected && 'opacity-75',
        pulse && 'motion-pulse',
      )}
    >
      <CardHeader className="gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {selectable && (
            <input
              type="checkbox"
              checked={selected}
              onChange={onToggleSelect}
              onClick={stop}
              aria-label={`Select finding: ${finding.title}`}
              className="h-4 w-4 rounded border-border-field accent-primary"
            />
          )}
          <EvidenceBadge state={state} />
          <Badge variant="neutral">{findingTypeLabels[finding.type]}</Badge>
          {reviewed && (
            <Badge variant={reviewStatusVariants[finding.review_status]}>
              {reviewStatusLabels[finding.review_status]}
            </Badge>
          )}
          {finding.needs_rereview && <Badge variant="primary">Needs re-review</Badge>}
          <button
            type="button"
            aria-label="Pin finding to sidebar"
            onClick={() => {
              addPin(window.localStorage, { userId: user?.id ?? null, workspaceId: workspace?.id ?? null }, {
                kind: 'finding',
                id: finding.id,
                projectId: finding.project_id,
                label: finding.title,
              })
              toast({ title: 'Pinned to sidebar', duration: 2000 })
            }}
            className="ml-auto rounded-sm p-1 text-text-faint transition-colors hover:text-primary"
          >
            <Pin aria-hidden className="h-3.5 w-3.5" />
          </button>
        </div>
        <CardTitle>{finding.title}</CardTitle>
        {!corrected && <p className="text-sm text-muted">{summary}</p>}
        {reviewMeta && <p className="text-xs text-muted">{reviewMeta}</p>}
        {previousMeta && (
          <p className="text-xs text-muted">
            {previousMeta}
            {previousReview?.note ? ` — “${previousReview.note}”` : ''}
            {previousReview?.reason ? ` (${reviewReasonLabel(previousReview.reason)})` : ''}
          </p>
        )}
      </CardHeader>

      {rejected ? (
        <CardContent>
          <details className="rounded-lg border border-border bg-bg p-3" onClick={stop}>
            <summary className="cursor-pointer text-xs font-medium text-muted">
              Show rejected finding
            </summary>
            <div className="mt-3 space-y-4">{body}</div>
          </details>
        </CardContent>
      ) : (
        <CardContent className="space-y-4">{body}</CardContent>
      )}

      <CardFooter className="flex-wrap justify-between gap-3">
        <div className="min-w-0">
          <Badge variant={reviewStatusVariants[finding.review_status]}>
            {reviewStatusLabels[finding.review_status]}
          </Badge>
        </div>
        {onAction && onReopen && (
          <div onClick={stop} onKeyDown={stop}>
            <ReviewControls
              finding={finding}
              onAction={onAction}
              onReopen={onReopen}
              showHints={showShortcuts}
            />
          </div>
        )}
      </CardFooter>
    </Card>
  )
}
