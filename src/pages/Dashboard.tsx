import { useCallback, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  FileOutput,
  FolderKanban,
  Plus,
  RefreshCw,
  Scale,
  Sparkles,
  UploadCloud,
} from 'lucide-react'
import { PageContainer, PageGrid } from '@/components/layout/PageLayout'
import { ActivityHeatmap } from '@/components/overview/ActivityHeatmap'
import { AttentionFeed } from '@/components/overview/AttentionFeed'
import {
  DecisionsCard,
  HealthCard,
  OutputsCard,
  OverviewStats,
  ReviewQueueCard,
  WorkloadCard,
} from '@/components/overview/OverviewRail'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { Spinner } from '@/components/ui/Spinner'
import { Tooltip } from '@/components/ui/Tooltip'
import { useLoadDemo } from '@/hooks/useLoadDemo'
import { useProjects } from '@/hooks/useProjects'
import { useToast } from '@/hooks/useToast'
import { useWorkspace } from '@/hooks/useWorkspace'
import { useWorkspaceFacts } from '@/hooks/useWorkspaceFacts'
import { getApiErrorMessage } from '@/lib/api/client'
import { runAnalysis } from '@/lib/api/analysis'
import { detectProjectDecisions } from '@/lib/api/decisions'
import { generateDocument } from '@/lib/api/documents'
import { beginActivity } from '@/lib/activity'
import { deriveInbox } from '@/lib/inbox/derive'
import { projectTabPath } from '@/lib/projectTabs'
import { triggerSparkles } from '@/lib/sparkle'
import { staggerStyle } from '@/lib/motion'
import { cn } from '@/lib/utils'

function greeting(now: Date): string {
  const hour = now.getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

type ActionKey = 'analysis' | 'upload' | 'decisions' | 'handover'

export default function Dashboard() {
  const {
    projects,
    activeProject,
    loading: projectsLoading,
    error: projectsError,
    refresh: refreshProjects,
  } = useProjects()
  const { workspace } = useWorkspace()
  const { load, loading: demoLoading } = useLoadDemo()
  const { toast } = useToast()
  const navigate = useNavigate()
  const factsResource = useWorkspaceFacts(projects)
  const facts = factsResource.data
  const [working, setWorking] = useState<ActionKey | null>(null)

  const activeFacts = useMemo(
    () => facts?.find((project) => project.id === activeProject?.id) ?? null,
    [facts, activeProject?.id],
  )

  const inboxItems = useMemo(() => (facts ? deriveInbox(facts) : []), [facts])

  const refreshAll = useCallback(() => {
    factsResource.refresh()
    refreshProjects()
  }, [factsResource, refreshProjects])

  const reviewedFindings = activeFacts
    ? activeFacts.findings.filter(
        (finding) =>
          !finding.resolvedAt &&
          (finding.reviewStatus === 'accepted' || finding.reviewStatus === 'corrected'),
      ).length
    : 0

  const recordCount = activeFacts?.records.length ?? activeProject?.recordCount ?? 0

  const actionState = useMemo<Record<ActionKey, { disabled: boolean; reason: string | null }>>(
    () => ({
      analysis: {
        disabled: !activeProject || recordCount < 2 || working !== null,
        reason: recordCount < 2 ? 'Add at least 2 records first' : null,
      },
      upload: {
        disabled: !activeProject || working !== null,
        reason: null,
      },
      decisions: {
        disabled: !activeProject || recordCount < 2 || working !== null,
        reason: recordCount < 2 ? 'Decisions are detected from records' : null,
      },
      handover: {
        disabled: !activeProject || reviewedFindings === 0 || working !== null,
        reason: reviewedFindings === 0 ? 'Review at least one finding first' : null,
      },
    }),
    [activeProject, recordCount, reviewedFindings, working],
  )

  const runAction = useCallback(
    async (key: ActionKey) => {
      if (!activeProject || actionState[key].disabled) return

      const endActivity = beginActivity()
      setWorking(key)

      try {
        if (key === 'analysis') {
          const result = await runAnalysis(activeProject.id)
          if ((activeFacts?.reviews?.pending ?? 0) === 0) {
            triggerSparkles()
          }
          toast({
            title: 'Analysis complete',
            description: `${result.counts.created} new, ${result.counts.updated} updated, ${result.counts.resolved} resolved findings.`,
          })
        } else if (key === 'decisions') {
          const result = await detectProjectDecisions(activeProject.id)
          toast({ title: 'Decision detection complete', description: result.message })
        } else if (key === 'handover') {
          const document = await generateDocument(activeProject.id, 'handover')
          toast({
            title: 'Handover generated',
            description: `Version ${document.version} is ready to review.`,
          })
          navigate(projectTabPath(activeProject.id, 'outputs'))
        }

        refreshAll()
      } catch (error) {
        console.error('[overview] action failed', key, error)
        toast({
          title: 'Action failed',
          description: getApiErrorMessage(error),
          variant: 'error',
        })
      } finally {
        endActivity()
        setWorking(null)
      }
    },
    [activeProject, actionState, activeFacts, navigate, refreshAll, toast],
  )

  const handleUpload = () => {
    if (!activeProject) return
    navigate(projectTabPath(activeProject.id, 'records'))
  }

  const hero = (
    <section
      aria-labelledby="dashboard-title"
      className="relative overflow-hidden rounded-xl border border-border bg-surface shadow-e1"
    >
      <div aria-hidden className="aurora absolute inset-0 opacity-80" />
      <div className="relative z-10 space-y-5 px-6 py-7">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="min-w-0 space-y-2">
            <p className="eyebrow">Command center{workspace ? ` · ${workspace.name}` : ''}</p>
            <h1
              id="dashboard-title"
              className="min-w-0 truncate text-h1 font-semibold tracking-tight text-text"
            >
              {activeProject ? activeProject.name : 'Continuity overview'}
            </h1>
            <p className="max-w-2xl text-sm text-text-muted">
              {activeProject
                ? (activeProject.description ??
                  `What needs you next in ${activeProject.name}, from real records and findings.`)
                : 'A single view of project continuity and evidence health.'}
            </p>
            {activeProject && (
              <p className="text-sm text-muted">
                {greeting(new Date())}. {inboxItems.length > 0
                  ? `${inboxItems.length} things across your workspace need attention.`
                  : "You're all caught up."}
              </p>
            )}
          </div>

          {activeProject && (
            <Link
              to={`/projects/${activeProject.id}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border-strong bg-surface px-4 text-sm font-medium text-text transition-colors duration-120 hover:border-primary-border hover:bg-surface-2"
            >
              Open project
              <ArrowRight aria-hidden className="h-4 w-4" />
            </Link>
          )}
        </div>

        {activeProject && (
          <div className="flex flex-wrap gap-2" aria-label="Quick actions">
            {(
              [
                { key: 'analysis', label: 'Run analysis', icon: RefreshCw },
                { key: 'upload', label: 'Upload records', icon: UploadCloud },
                { key: 'decisions', label: 'Detect decisions', icon: Scale },
                { key: 'handover', label: 'Generate handover', icon: FileOutput },
              ] as const
            ).map(({ key, label, icon: Icon }) => {
              const state = actionState[key]
              const button = (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={state.disabled}
                  loading={working === key}
                  onClick={() =>
                    key === 'upload' ? handleUpload() : void runAction(key)
                  }
                >
                  <Icon aria-hidden className="h-3.5 w-3.5" />
                  {label}
                </Button>
              )

              return (
                <span key={key} className={cn(state.disabled && 'cursor-not-allowed')}>
                  {state.reason ? (
                    <Tooltip content={state.reason}>
                      <span>{button}</span>
                    </Tooltip>
                  ) : (
                    button
                  )}
                </span>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )

  if (projectsLoading) {
    return (
      <PageContainer>
        {hero}
        <div className="motion-crossfade flex justify-center rounded-xl border border-border bg-surface py-16">
          <Spinner label="Loading your workspace" />
        </div>
      </PageContainer>
    )
  }

  if (projectsError) {
    return (
      <PageContainer>
        {hero}
        <ErrorState
          title="Your workspace could not be loaded"
          message={projectsError}
          onRetry={refreshAll}
        />
      </PageContainer>
    )
  }

  if (!activeProject) {
    return (
      <PageContainer>
        {hero}
        <EmptyState
          icon={FolderKanban}
          illustration="projects"
          title="Create your first project"
          description="Projects hold the records, claims and findings that NEXUM tracks over time. Load the demo to see a populated project."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button onClick={load} loading={demoLoading}>
                <Sparkles aria-hidden className="h-4 w-4" />
                Load demo project
              </Button>
              <Button variant="secondary" onClick={() => navigate('/projects')}>
                <Plus aria-hidden className="h-4 w-4" />
                New project
              </Button>
            </div>
          }
        />
      </PageContainer>
    )
  }

  const findingsHref = projectTabPath(activeProject.id, 'findings')
  const outputsHref = projectTabPath(activeProject.id, 'outputs')

  return (
    <PageContainer>
      {hero}

      {factsResource.error ? (
        <ErrorState
          title="Overview could not be loaded"
          message={factsResource.error}
          onRetry={refreshAll}
        />
      ) : (
        <>
          <OverviewStats
            facts={activeFacts}
            loading={factsResource.loading}
            findingsHref={findingsHref}
          />

          <PageGrid
            main={
              <>
                <Card>
                  <CardHeader className="flex-row items-start justify-between gap-3">
                    <div>
                      <CardTitle>Needs your attention</CardTitle>
                      <p className="mt-0.5 text-sm text-text-muted">
                        Pending reviews, stale evidence and open decisions.
                      </p>
                    </div>
                    {inboxItems.length > 0 && (
                      <Badge variant="gold">{inboxItems.length}</Badge>
                    )}
                  </CardHeader>
                  <CardContent className="pt-3">
                    <AttentionFeed
                      items={inboxItems}
                      loading={factsResource.loading}
                      error={null}
                    />
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex-row items-start justify-between gap-3">
                    <div>
                      <CardTitle>Recent projects</CardTitle>
                      <p className="mt-0.5 text-sm text-text-muted">
                        Jump back into active work.
                      </p>
                    </div>
                    <Link
                      to="/projects"
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:text-primary-hover"
                    >
                      All projects
                      <ArrowRight aria-hidden className="h-3 w-3" />
                    </Link>
                  </CardHeader>
                  <CardContent className="pt-3">
                    {projects.length === 0 ? (
                      <p className="text-sm text-muted">No projects yet.</p>
                    ) : (
                      <div className="motion-stagger grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {projects.slice(0, 4).map((project, index) => (
                          <Link
                            key={project.id}
                            to={`/projects/${project.id}`}
                            style={staggerStyle(index)}
                            className="rounded-lg border border-border bg-surface-2/40 p-3 transition-colors duration-120 hover:border-primary-border"
                          >
                            <p className="truncate text-sm font-medium text-text">
                              {project.name}
                            </p>
                            <p className="mt-0.5 text-xs text-muted">
                              {project.recordCount} {project.recordCount === 1 ? 'record' : 'records'}
                            </p>
                          </Link>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Project activity</CardTitle>
                    <p className="mt-0.5 text-sm text-text-muted">
                      Records, reviews and decision detection over time.
                    </p>
                  </CardHeader>
                  <CardContent className="pt-3">
                    {activeFacts ? (
                      <ActivityHeatmap
                        records={activeFacts.records}
                        findings={activeFacts.findings}
                        decisions={activeFacts.decisions}
                      />
                    ) : (
                      <p className="text-sm text-muted">Loading activity…</p>
                    )}
                  </CardContent>
                </Card>
              </>
            }
            rail={
              <>
                <HealthCard facts={activeFacts} loading={factsResource.loading} />
                <ReviewQueueCard
                  facts={activeFacts}
                  loading={factsResource.loading}
                  findingsHref={findingsHref}
                />
                <DecisionsCard facts={activeFacts} loading={factsResource.loading} />
                <OutputsCard
                  facts={activeFacts}
                  loading={factsResource.loading}
                  outputsHref={outputsHref}
                />
                <WorkloadCard facts={activeFacts} loading={factsResource.loading} />
              </>
            }
          />
        </>
      )}
    </PageContainer>
  )
}
