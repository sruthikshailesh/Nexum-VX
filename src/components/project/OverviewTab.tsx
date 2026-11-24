import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { MapPreview } from '@/components/project/MapPreview'
import { PageGrid } from '@/components/layout/PageLayout'
import {
  DecisionsCard,
  HealthCard,
  OutputsCard,
  ReviewQueueCard,
  WorkloadCard,
} from '@/components/overview/OverviewRail'
import { StatCard } from '@/components/ui/StatCard'
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Circle,
  FileOutput,
  SearchCheck,
  UploadCloud,
  X,
} from 'lucide-react'
import { NoFindingsExplanation } from '@/components/project/NoFindingsExplanation'
import { ReviewProgress } from '@/components/review/ReviewProgress'
import { projectTabPath, type ProjectTabKey } from '@/lib/projectTabs'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { ErrorState } from '@/components/ui/ErrorState'
import { EvidenceBadge } from '@/components/ui/EvidenceBadge'
import { Skeleton, SkeletonLines } from '@/components/ui/Skeleton'
import { useCachedResource } from '@/hooks/useCachedResource'
import { cacheKeys } from '@/lib/api/cache'
import { listFindingsWithEvidence, type FindingWithEvidence } from '@/lib/api/analysis'
import { formatRelativeTime } from '@/lib/format'
import { readChecklistDismissed, writeChecklistDismissed } from '@/lib/projectPrefs'
import { recordTypeOrder, recordTypes } from '@/lib/record-types'
import { cn } from '@/lib/utils'
import type { ProjectActivityKind, ProjectSummaryData } from '@/lib/api/projects'
import type { ProjectFacts } from '@/lib/overview/types'
import { decisionCardCounts } from '@/lib/api/decisions'
import { totalFindings } from '@/lib/api/findings'
import type { RecordType } from '@/types/database'

const ACTIVITY_ICON: Record<ProjectActivityKind, typeof Activity> = {
  record: Activity,
  source: UploadCloud,
  finding: SearchCheck,
  review: CheckCircle2,
  document: FileOutput,
}

const ACTIVITY_LABEL: Record<ProjectActivityKind, string> = {
  record: 'Record added',
  source: 'Source added',
  finding: 'Finding created',
  review: 'Finding reviewed',
  document: 'Document generated',
}

interface OverviewTabProps {
  projectId: string
  summary: ProjectSummaryData | null
  summaryLoading: boolean
  summaryError: string | null
  onRetrySummary: () => void
  running: boolean
  analysisAvailable: boolean
  onRunAnalysis: () => void
  onNavigate: (tab: ProjectTabKey) => void
  onOpenRecords: (type: RecordType) => void
  onOpenRef: (refId: string) => void
  facts: ProjectFacts | null
  factsLoading: boolean
  factsError: string | null
  onRetryFacts: () => void
}

export function OverviewTab({
  projectId,
  summary,
  summaryLoading,
  summaryError,
  onRetrySummary,
  running,
  analysisAvailable,
  onRunAnalysis,
  onNavigate,
  onOpenRecords,
  onOpenRef,
  facts,
  factsLoading,
  factsError,
  onRetryFacts,
}: OverviewTabProps) {
  const [checklistDismissed, setChecklistDismissed] = useState(() =>
    readChecklistDismissed(projectId),
  )

  const loadFindings = useCallback(() => listFindingsWithEvidence(projectId), [projectId])
  const findingsResource = useCachedResource<FindingWithEvidence[]>(
    cacheKeys.findings(projectId),
    loadFindings,
    'Findings',
  )
  const findings = findingsResource.data
  const findingsLoading = findingsResource.loading
  const findingsError = findingsResource.error
  const onRetryFindings = findingsResource.refresh

  if (summaryError) {
    return <ErrorState message={summaryError} onRetry={onRetrySummary} />
  }

  if (summaryLoading || !summary) {
    return (
      <div className="space-y-6">
        <Card>
          <CardContent className="space-y-3">
            <Skeleton className="h-4 w-40" />
            <SkeletonLines lines={4} />
          </CardContent>
        </Card>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {recordTypeOrder.map((type) => (
            <Skeleton key={type} className="h-24" />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-52" />
          <Skeleton className="h-52" />
        </div>
      </div>
    )
  }

  const openFindings = findings ?? []
  const reviewed = openFindings.filter((item) => item.finding.review_status !== 'pending')
  const findingsTotal = totalFindings(summary.findings)
  const stale = Boolean(
    summary.latestRun?.finishedAt &&
      summary.lastRecordChange &&
      summary.lastRecordChange > summary.latestRun.finishedAt,
  )

  const steps = [
    {
      key: 'records',
      label: 'Add records',
      detail: 'Import files or load the demo project.',
      done: summary.recordTotal > 0,
      action: { label: 'Add records', onClick: () => onNavigate('records') },
    },
    {
      key: 'analysis',
      label: 'Run analysis',
      detail: 'Compare records and verify claims.',
      done: summary.latestRun !== null,
      action: {
        label: 'Run analysis',
        onClick: onRunAnalysis,
        disabled: !analysisAvailable || running,
      },
    },
    {
      key: 'review',
      label: 'Review findings',
      detail: 'Accept, correct or reject what analysis found.',
      done: reviewed.length > 0,
      action: { label: 'Review findings', onClick: () => onNavigate('findings') },
    },
    {
      key: 'handover',
      label: 'Generate a handover',
      detail: 'Turn reviewed findings into a document.',
      done: summary.documents.handovers > 0,
      action: { label: 'View outputs', onClick: () => onNavigate('outputs') },
    },
    {
      key: 'decisions',
      label: 'Review decisions',
      detail: 'Confirm decisions found in your records.',
      done: Boolean(
        summary.decisions &&
          (summary.decisions.accepted > 0 || summary.decisions.rejected > 0),
      ),
      action: { label: 'Review decisions', onClick: () => { window.location.assign('/decisions') } },
    },
  ]

  const nextStep = steps.find((step) => !step.done)
  const checklistComplete = !nextStep

  const attention = openFindings
    .filter(
      (item) =>
        item.finding.review_status === 'pending' &&
        (item.finding.state === 'conflicting' || item.finding.state === 'unknown'),
    )
    .sort((a, b) => {
      const severity = (state: string) => (state === 'conflicting' ? 0 : 1)
      return severity(a.finding.state) - severity(b.finding.state)
    })
    .slice(0, 3)

  return (
    <div className="space-y-6">
      <PageGrid
        main={
          <>
      {stale && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gold-border bg-gold-soft px-4 py-2.5 text-sm text-gold">
          <span>Records changed since the last analysis. Findings may be out of date.</span>
          <Button
            size="sm"
            variant="secondary"
            onClick={onRunAnalysis}
            disabled={!analysisAvailable || running}
          >
            Run again
          </Button>
        </div>
      )}

      {summary.reviews && summary.reviews.total > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>Review progress</CardTitle>
            <CardDescription>Accepted, corrected and rejected findings.</CardDescription>
          </CardHeader>
          <CardContent>
            <ReviewProgress counts={summary.reviews} />
          </CardContent>
        </Card>
      )}

      {summary.decisions && (
        <Link to="/decisions" className="block">
          <StatCard
            label="Decisions identified"
            value={decisionCardCounts(summary.decisions).identified}
            hint={`${decisionCardCounts(summary.decisions).confirmed} confirmed`}
            tone={decisionCardCounts(summary.decisions).open > 0 ? 'gold' : 'default'}
          />
        </Link>
      )}

      {!checklistComplete && !checklistDismissed && (
        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3 pb-3">
            <div className="space-y-1">
              <CardTitle>Getting started</CardTitle>
              <CardDescription>Four steps to a verified handover.</CardDescription>
            </div>
            <button
              type="button"
              aria-label="Dismiss getting started"
              onClick={() => {
                writeChecklistDismissed(projectId, true)
                setChecklistDismissed(true)
              }}
              className="rounded-lg p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-text"
            >
              <X aria-hidden className="h-4 w-4" />
            </button>
          </CardHeader>
          <CardContent className="space-y-3">
            <ol className="space-y-2">
              {steps.map((step) => {
                const isNext = nextStep?.key === step.key

                return (
                  <li
                    key={step.key}
                    className={cn(
                      'flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2',
                      isNext ? 'border-primary-border bg-primary-fill' : 'border-border bg-bg',
                    )}
                  >
                    {step.done ? (
                      <CheckCircle2
                        aria-hidden
                        className="h-4 w-4 shrink-0 text-evidence-verified"
                      />
                    ) : (
                      <Circle aria-hidden className="h-4 w-4 shrink-0 text-muted" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          'text-sm font-medium',
                          step.done ? 'text-muted line-through' : 'text-text',
                        )}
                      >
                        {step.label}
                      </p>
                      <p className="text-xs text-muted">{step.detail}</p>
                    </div>
                    <span className="text-micro uppercase tracking-wider text-muted">
                      {step.done ? 'Done' : 'Not done'}
                    </span>
                  </li>
                )
              })}
            </ol>

            {nextStep && (
              <div className="flex justify-end">
                <Button
                  size="sm"
                  onClick={nextStep.action.onClick}
                  disabled={'disabled' in nextStep.action && nextStep.action.disabled}
                  loading={nextStep.key === 'analysis' && running}
                >
                  {nextStep.action.label}
                  <ArrowRight aria-hidden className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <section aria-labelledby="record-types-heading" className="space-y-3">
        <h2 id="record-types-heading" className="text-sm font-semibold text-text">
          Records by type
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {recordTypeOrder.map((type) => {
            const meta = recordTypes[type]
            const Icon = meta.icon

            return (
              <button
                key={type}
                type="button"
                onClick={() => onOpenRecords(type)}
                className="rounded-xl border border-border bg-surface p-4 text-left transition-colors hover:border-primary-border"
              >
                <Icon aria-hidden className="h-4 w-4 text-muted" />
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-text">
                  {summary.typeCounts[type]}
                </p>
                <p className="text-xs text-muted">{meta.label}</p>
              </button>
            )
          })}
        </div>
      </section>

      {analysisAvailable && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle>Needs attention</CardTitle>
            <CardDescription>Pending conflicts and unknowns, most serious first.</CardDescription>
          </CardHeader>
          <CardContent>
            {findingsLoading ? (
              <SkeletonLines lines={3} />
            ) : findingsError ? (
              <div className="space-y-2">
                <p className="text-sm text-muted">{findingsError}</p>
                <Button size="sm" variant="secondary" onClick={onRetryFindings}>
                  Retry
                </Button>
              </div>
            ) : summary.latestRun === null ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted">Run analysis to compare your records.</p>
                <Button size="sm" onClick={onRunAnalysis} loading={running}>
                  Run analysis
                </Button>
              </div>
            ) : findingsTotal === 0 ? (
              <NoFindingsExplanation
                records={summary.latestRun?.recordCount ?? summary.recordTotal}
                links={summary.linkTotal}
              />
            ) : attention.length === 0 ? (
              <p className="text-sm text-muted">
                No pending conflicts or unknowns. All {findingsTotal} findings are reviewed.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {attention.map((item) => (
                  <li key={item.finding.id}>
                    <Link
                      to={`/findings/${item.finding.id}`}
                      className="flex items-center gap-3 py-2.5 transition-colors hover:text-primary"
                    >
                      <EvidenceBadge state={item.finding.state} />
                      <span className="min-w-0 flex-1 truncate text-sm text-text">
                        {item.finding.title}
                      </span>
                      <ArrowRight aria-hidden className="h-3.5 w-3.5 shrink-0 text-muted" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      <MapPreview projectId={projectId} onOpenMap={() => onNavigate('map')} />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle>Latest activity</CardTitle>
          <CardDescription>Records, sources, findings, reviews and documents.</CardDescription>
        </CardHeader>
        <CardContent>
          {summary.activity.length === 0 ? (
            <p className="text-sm text-muted">No activity yet.</p>
          ) : (
            <ol className="relative space-y-4 border-l border-border pl-4">
              {summary.activity.map((item) => {
                const Icon = ACTIVITY_ICON[item.kind]

                return (
                  <li key={item.id} className="relative">
                    <span
                      aria-hidden
                      className="absolute -left-[23px] top-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-border bg-surface"
                    >
                      <Icon className="h-2.5 w-2.5 text-muted" />
                    </span>
                    <p className="text-xs text-muted">
                      {ACTIVITY_LABEL[item.kind]} · {formatRelativeTime(item.at)}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2">
                      {item.refId ? (
                        <button
                          type="button"
                          onClick={() => onOpenRef(item.refId ?? '')}
                          className="font-mono text-fine text-primary transition-colors hover:text-primary-hover"
                        >
                          {item.refId}
                        </button>
                      ) : null}
                      <span className="min-w-0 truncate text-sm text-text">{item.title}</span>
                      {item.detail && item.kind !== 'record' && (
                        <Badge variant="neutral">{item.detail}</Badge>
                      )}
                    </div>
                  </li>
                )
              })}
            </ol>
          )}
        </CardContent>
      </Card>
          </>
        }
        rail={
          <>
            {factsError && (
              <Card>
                <CardContent className="space-y-2">
                  <p className="text-sm text-muted">{factsError}</p>
                  <Button size="sm" variant="secondary" onClick={onRetryFacts}>
                    Retry
                  </Button>
                </CardContent>
              </Card>
            )}
            <HealthCard facts={facts} loading={factsLoading} />
            <ReviewQueueCard
              facts={facts}
              loading={factsLoading}
              findingsHref={projectTabPath(projectId, 'findings')}
            />
            <DecisionsCard facts={facts} loading={factsLoading} />
            <OutputsCard
              facts={facts}
              loading={factsLoading}
              outputsHref={projectTabPath(projectId, 'outputs')}
            />
            <WorkloadCard facts={facts} loading={factsLoading} />
          </>
        }
      />
    </div>
  )
}
