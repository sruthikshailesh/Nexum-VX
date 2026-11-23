import { Link, useNavigate } from 'react-router-dom'
import { AlertCircle, ArrowRight, FolderKanban, Plus, Sparkles } from 'lucide-react'
import { AmbientField } from '@/components/brand/AmbientField'
import { OverviewPanel } from '@/components/nexum/OverviewPanel'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Spinner } from '@/components/ui/Spinner'
import { useLoadDemo } from '@/hooks/useLoadDemo'
import { useProjectOverview } from '@/hooks/useProjectOverview'
import { useProjects } from '@/hooks/useProjects'
import { useRecordPreview } from '@/hooks/useRecordPreview'

export default function Dashboard() {
  const { activeProject, loading: projectsLoading, error: projectsError, refresh } = useProjects()
  const activeProjectId = activeProject?.id ?? null
  const {
    overview,
    loading: overviewLoading,
    error: overviewError,
    refresh: refreshOverview,
  } = useProjectOverview(activeProjectId)
  const { load, loading: demoLoading } = useLoadDemo()
  const { openRecord } = useRecordPreview()
  const navigate = useNavigate()

  const openFromActiveProject = (refId: string) => {
    if (activeProjectId) {
      openRecord(refId, activeProjectId)
    }
  }

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="dashboard-title"
        className="relative overflow-hidden rounded-xl border border-border bg-surface shadow-e1"
      >
        <AmbientField intensity="low" mask="radial" />
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-6 px-6 py-7">
          <div className="min-w-0 space-y-2">
            <p className="eyebrow">Dashboard</p>
            <h1
              id="dashboard-title"
              className="min-w-0 truncate text-h1 font-semibold tracking-tight text-text"
            >
              {activeProject ? activeProject.name : 'Continuity overview'}
            </h1>
            <p className="max-w-2xl text-sm text-text-muted">
              {activeProject
                ? (activeProject.description ??
                  `Continuity overview for ${activeProject.name}.`)
                : 'A single view of project continuity and evidence health.'}
            </p>
          </div>

          {activeProject && (
            <div className="flex flex-wrap items-end gap-6">
              <div>
                <p className="eyebrow">Records</p>
                <p className="tabular mt-1 font-mono text-h2 font-semibold text-text">
                  {activeProject.recordCount}
                </p>
              </div>
              <Link
                to={`/projects/${activeProject.id}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border-strong bg-surface px-4 text-sm font-medium text-text transition-colors duration-120 hover:border-primary-border hover:bg-surface-2"
              >
                Open project
                <ArrowRight aria-hidden className="h-4 w-4" />
              </Link>
            </div>
          )}
        </div>
      </section>

      {projectsLoading ? (
        <div className="motion-crossfade flex justify-center rounded-xl border border-border bg-surface py-16">
          <Spinner label="Loading your workspace" />
        </div>
      ) : projectsError ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
            <AlertCircle aria-hidden className="h-6 w-6 text-evidence-conflicting" />
            <div className="space-y-1">
              <p className="text-sm font-medium text-text">Your workspace could not be loaded</p>
              <p className="mx-auto max-w-md text-sm text-muted">{projectsError}</p>
            </div>
            <Button variant="secondary" onClick={refresh}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : !activeProject ? (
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
      ) : overviewLoading ? (
        <div className="motion-crossfade flex justify-center rounded-xl border border-border bg-surface py-12">
          <Spinner label="Loading project overview" />
        </div>
      ) : overviewError ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-4 py-10 text-center">
            <AlertCircle aria-hidden className="h-6 w-6 text-evidence-conflicting" />
            <div className="space-y-1">
              <p className="text-sm font-medium text-text">Overview could not be loaded</p>
              <p className="mx-auto max-w-md text-sm text-muted">{overviewError}</p>
            </div>
            <Button variant="secondary" onClick={refreshOverview}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : overview ? (
        <div className="motion-crossfade">
          <OverviewPanel overview={overview} onOpenRef={openFromActiveProject} />
        </div>
      ) : null}
    </div>
  )
}