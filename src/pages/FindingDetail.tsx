import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Pin } from 'lucide-react'
import { PageHeading } from '@/components/layout/PageHeading'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { useWorkspace } from '@/hooks/useWorkspace'
import { addPin } from '@/lib/sidebar/pins'
import { pushRecent } from '@/lib/sidebar/recents'
import { Spinner } from '@/components/ui/Spinner'
import { EvidenceBadge } from '@/components/ui/EvidenceBadge'
import { Badge } from '@/components/ui/Badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { ErrorState } from '@/components/ui/ErrorState'
import { ReviewControls } from '@/components/review/ReviewControls'
import { ReviewDialogs, useReviewFlow } from '@/components/review/ReviewFlow'
import { ReviewHistory } from '@/components/review/ReviewHistory'
import { getFinding, type FindingListItem } from '@/lib/api/analysis'
import { listReviews, type ReviewRecord } from '@/lib/api/reviews'
import { REVIEW_MEANINGS } from '@/lib/review'
import { findingTypeLabels, reviewStatusLabels, reviewStatusVariants } from '@/lib/findings'
import { formatRelativeTime } from '@/lib/format'
import { EvidenceTrail, type EvidenceNode } from '@/components/nexum/EvidenceTrail'
import { cn } from '@/lib/utils'

const RULE_DESCRIPTIONS: Record<string, string> = {
  outdated_doc:
    'Detects documents that mention a subject later removed, where removal is corroborated by multiple records.',
  owner_mismatch: 'Detects issue/task pairs with differing owners.',
  blocked_dependency: 'Detects blocked work and missing/cyclical blockers.',
  missing_rationale: 'Detects sensitive changes without documented rationale.',
  incomplete_work: 'Detects work marked complete without merged code.',
  verified_resolution: 'Confirms closed issues with merged PRs.',
}

export default function FindingDetail() {
  const { id } = useParams()
  const { user } = useAuth()
  const { workspace } = useWorkspace()
  const { toast } = useToast()
  const [finding, setFinding] = useState<FindingListItem | null>(null)
  const [reviews, setReviews] = useState<ReviewRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)

  const flow = useReviewFlow({
    onOptimistic: (_findingId, fields) => {
      setFinding((current) => (current ? { ...current, ...fields } : current))
    },
    onChanged: () => setVersion((value) => value + 1),
    onRollback: () => setVersion((value) => value + 1),
    onStale: () => setVersion((value) => value + 1),
  })

  const load = useCallback(async () => {
    if (!id) return
    setError(null)
    try {
      const [detail, history] = await Promise.all([getFinding(id), listReviews(id)])
      setFinding(detail)
      setReviews(history)
    } catch (e) {
      console.error('[finding detail] load failed', e)
      setError(e instanceof Error ? e.message : 'The finding could not be loaded.')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load, version])

  useEffect(() => {
    if (!finding) return
    pushRecent(window.localStorage, { userId: user?.id ?? null, workspaceId: workspace?.id ?? null }, {
      kind: 'finding',
      id: finding.id,
      projectId: finding.project_id,
      label: finding.title,
      to: `/findings/${finding.id}`,
    })
  }, [finding, user?.id, workspace?.id])

  if (loading && !finding) {
    return (
      <div className="flex justify-center py-12">
        <Spinner label="Loading finding" />
      </div>
    )
  }

  if (error) {
    return <ErrorState title="Finding could not be loaded" message={error} onRetry={() => void load()} />
  }

  if (!finding) return <div className="py-12 text-center text-muted">Finding not found.</div>

  const trail: EvidenceNode[] = (finding.evidence ?? []).map((node) => ({
    label: node.label ?? 'MENTIONS',
    refId: node.record?.ref_id ?? '',
    excerpt: node.excerpt ?? undefined,
    stance: node.stance,
  }))

  const reviewed = finding.review_status !== 'pending'
  const corrected = finding.review_status === 'corrected'
  const rejected = finding.review_status === 'rejected'
  const previousReview = reviews[0] ?? null
  const humanSummary = finding.human_summary?.trim() ?? ''

  return (
    <div className="space-y-6">
      <PageHeading
        title={finding.title}
        description={corrected && humanSummary ? humanSummary : (finding.summary ?? '')}
      />

      <div className="flex flex-wrap items-center gap-2">
        <EvidenceBadge state={corrected && finding.human_state ? finding.human_state : finding.state} />
        <Badge variant="neutral">
          {findingTypeLabels[finding.type] ?? String(finding.type ?? '')}
        </Badge>
        <Badge variant={reviewStatusVariants[finding.review_status]}>
          {reviewStatusLabels[finding.review_status]}
        </Badge>
        {finding.needs_rereview && <Badge variant="primary">Needs re-review</Badge>}
        {reviewed && finding.reviewed_at && (
          <span className="text-xs text-muted">
            {reviewStatusLabels[finding.review_status]} by{' '}
            {previousReview?.reviewerName ?? 'Workspace member'} ·{' '}
            {formatRelativeTime(finding.reviewed_at)}
          </span>
        )}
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
          <Pin aria-hidden className="h-4 w-4" />
        </button>
      </div>

      {finding.needs_rereview && previousReview && (
        <p className="rounded-lg border border-primary-border bg-primary-fill px-3 py-2 text-xs text-muted">
          Previously{' '}
          {previousReview.decision === 'pending'
            ? 'reopened'
            : reviewStatusLabels[previousReview.decision].toLowerCase()}{' '}
          on {formatRelativeTime(previousReview.created_at)}
          {previousReview.note ? ` — “${previousReview.note}”` : ''}. The evidence changed, so this
          finding is open again.
        </p>
      )}

      {corrected && (
        <Card className="border-primary-border bg-primary-fill">
          <CardHeader className="pb-2">
            <CardTitle>Your correction</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <EvidenceBadge state={finding.human_state ?? finding.state} />
              <span className="text-xs text-muted">
                Engine said {finding.state}
              </span>
            </div>
            {humanSummary && <p className="text-sm text-text">{humanSummary}</p>}
          </CardContent>
        </Card>
      )}

      {corrected && (
        <details className="rounded-lg border border-border bg-surface p-3">
          <summary className="cursor-pointer text-sm font-medium">Original finding</summary>
          <div className="mt-2 space-y-1.5">
            <EvidenceBadge state={finding.state} />
            <p className="text-sm text-muted">{finding.summary}</p>
          </div>
        </details>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle>Review</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Badge variant={reviewStatusVariants[finding.review_status]}>
              {reviewStatusLabels[finding.review_status]}
            </Badge>
            <ReviewControls
              finding={finding}
              onAction={(decision, target) => flow.open(decision, target)}
              onReopen={(target) => void flow.reopen(target)}
              size="md"
              showHints
            />
          </div>

          <dl className="space-y-1.5 text-xs">
            <div className="flex gap-2">
              <dt className="w-20 shrink-0 font-medium text-text">Accept</dt>
              <dd className="text-muted">{REVIEW_MEANINGS.accepted}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-20 shrink-0 font-medium text-text">Correct</dt>
              <dd className="text-muted">{REVIEW_MEANINGS.corrected}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-20 shrink-0 font-medium text-text">Reject</dt>
              <dd className="text-muted">{REVIEW_MEANINGS.rejected}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-20 shrink-0 font-medium text-text">Reopen</dt>
              <dd className="text-muted">Sets it back to pending.</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card className={cn(rejected && 'opacity-80')}>
        <CardHeader className="pb-3">
          <CardTitle>Evidence</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <EvidenceTrail nodes={trail} />

          {finding.recommended_action && (
            <div className="rounded-lg border border-border border-l-2 border-l-primary bg-bg p-3">
              <p className="text-xs font-medium uppercase text-primary">Recommended action</p>
              <p className="mt-1 text-sm">{finding.recommended_action}</p>
            </div>
          )}

          {Array.isArray(finding.caveats) && finding.caveats.length > 0 && (
            <div className="rounded-lg border border-border bg-surface-2 p-3 text-xs text-text-muted">
              {(finding.caveats as string[]).join(' ')}
            </div>
          )}

          {Array.isArray(finding.open_questions) && finding.open_questions.length > 0 && (
            <div className="text-xs text-muted">
              {(finding.open_questions as string[]).join(' ')}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle>Review history</CardTitle>
        </CardHeader>
        <CardContent>
          <ReviewHistory reviews={reviews} currentHash={finding.evidence_hash} />
        </CardContent>
      </Card>

      <details className="rounded-lg border border-border bg-surface p-3">
        <summary className="cursor-pointer text-sm font-medium">How NEXUM decided</summary>
        <div className="mt-2 space-y-2 text-xs text-muted">
          <p>
            Rule: {finding.rule_id ?? ''} — {RULE_DESCRIPTIONS[finding.rule_id ?? ''] ?? ''}
          </p>
          <p>Records examined: {trail.map((node) => node.refId).join(', ')}</p>
          <ul className="list-disc pl-4">
            {(Array.isArray(finding.reasoning) ? (finding.reasoning as string[]) : []).map(
              (reason, index) => (
                <li key={index}>{reason}</li>
              ),
            )}
          </ul>
        </div>
      </details>

      <Link to="/findings" className="text-xs text-primary">
        Back to findings
      </Link>

      <ReviewDialogs flow={flow} />
    </div>
  )
}
