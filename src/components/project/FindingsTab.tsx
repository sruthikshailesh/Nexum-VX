import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { SearchCheck } from 'lucide-react'
import { NoFindingsExplanation } from '@/components/project/NoFindingsExplanation'
import { ReviewQueue } from '@/components/review/ReviewQueue'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { Skeleton } from '@/components/ui/Skeleton'
import { useCachedResource } from '@/hooks/useCachedResource'
import { cacheKeys, invalidateCache } from '@/lib/api/cache'
import { listFindingsWithEvidence, type FindingWithEvidence } from '@/lib/api/analysis'
import { listLatestReviewsForFindings, type ReviewRecord } from '@/lib/api/reviews'
import { evidenceStateOrder, evidenceStates } from '@/lib/evidence'
import { EvidenceStateIcon } from '@/components/ui/EvidenceStateIcon'
import { staggerStyle } from '@/lib/motion'
import { cn } from '@/lib/utils'
import type { ProjectAnalysisInfo, ProjectSummaryData } from '@/lib/api/projects'

interface FindingsTabProps {
  projectId: string
  summary: ProjectSummaryData | null
  latestRun: ProjectAnalysisInfo | null
  analysisAvailable: boolean
  running: boolean
  onRunAnalysis: () => void
  /** Reload the project summary after a review, so counts and progress agree. */
  onReviewed?: () => void
}

export function FindingsTab({
  projectId,
  summary,
  latestRun,
  analysisAvailable,
  running,
  onRunAnalysis,
  onReviewed,
}: FindingsTabProps) {
  const navigate = useNavigate()
  const [reviews, setReviews] = useState<Map<string, ReviewRecord>>(new Map())
  const [reviewsToken, setReviewsToken] = useState(0)

  const loadFindings = useCallback(
    () => listFindingsWithEvidence(projectId),
    [projectId],
  )
  const findingsResource = useCachedResource<FindingWithEvidence[]>(
    cacheKeys.findings(projectId),
    loadFindings,
    'Findings',
  )

  const allFindings = useMemo(() => findingsResource.data ?? [], [findingsResource.data])
  const findingIds = useMemo(
    () => allFindings.map((item) => item.finding.id),
    [allFindings],
  )
  const findingKey = findingIds.join(',')

  useEffect(() => {
    if (findingIds.length === 0) {
      return
    }

    let active = true

    void listLatestReviewsForFindings(findingIds)
      .then((map) => {
        if (active) setReviews(map)
      })
      .catch((error: unknown) => {
        console.error('[findings tab] could not load reviews', error)
      })

    return () => {
      active = false
    }
    // The key is the set of finding ids, not the array identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [findingKey, reviewsToken])

  const reload = useCallback(() => {
    invalidateCache(cacheKeys.findings(projectId))
    findingsResource.refresh()
    setReviewsToken((token) => token + 1)
    onReviewed?.()
  }, [projectId, findingsResource, onReviewed])

  const counts = summary?.findings

  if (findingsResource.error) {
    return (
      <ErrorState
        title="Findings could not be loaded"
        message={findingsResource.error}
        onRetry={findingsResource.refresh}
      />
    )
  }

  if (!summary && findingsResource.loading) {
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <Skeleton className="h-40" />
      </div>
    )
  }

  if (!latestRun && allFindings.length === 0) {
    return analysisAvailable ? (
      <EmptyState
        icon={SearchCheck}
        illustration="findings"
        title="Run analysis to compare your records"
        description="NEXUM compares documents, meetings, issues, pull requests and commits to find stale claims and contradictions."
        action={
          <Button onClick={onRunAnalysis} loading={running}>
            Run analysis
          </Button>
        }
      />
    ) : (
      <EmptyState
        icon={SearchCheck}
        illustration="findings"
        title="Analysis arrives in the next phase"
        description="Findings appear here once NEXUM can compare your records."
      />
    )
  }

  // Analysis ran and nothing matched: explain what was checked instead of an
  // empty list (and never imply that findings exist).
  if (latestRun && allFindings.length === 0 && !findingsResource.loading) {
    return (
      <div className="space-y-4">
        <NoFindingsExplanation
          records={latestRun.recordCount ?? summary?.recordTotal ?? 0}
          links={summary?.linkTotal ?? 0}
        />
        <div className="flex justify-end">
          <Button variant="secondary" size="sm" onClick={onRunAnalysis} loading={running}>
            Run analysis again
          </Button>
        </div>
      </div>
    )
  }

  const stateTiles = (
    <div className="motion-stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
      {evidenceStateOrder.map((state, index) => {
        const meta = evidenceStates[state]

        return (
          <div
            key={state}
            className="rounded-xl border border-border bg-surface p-3"
            style={staggerStyle(index)}
          >
            <div className="flex items-center gap-2">
              <EvidenceStateIcon state={state} className={cn('h-3 w-3', meta.textClassName)} />
              <span className="text-xs font-medium text-text">{meta.label}</span>
            </div>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-text">
              {counts ? counts[state] : '—'}
            </p>
            <p className="mt-0.5 line-clamp-2 text-fine text-muted">{meta.description}</p>
          </div>
        )
      })}
    </div>
  )

  return (
    <ReviewQueue
      items={allFindings}
      loading={findingsResource.loading}
      error={null}
      reviews={reviews}
      onRetry={findingsResource.refresh}
      onChanged={reload}
      onStale={reload}
      onOpenDetail={(id) => navigate(`/findings/${id}`)}
      header={stateTiles}
    />
  )
}
