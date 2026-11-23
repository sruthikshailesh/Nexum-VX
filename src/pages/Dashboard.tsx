import { Link, useNavigate } from 'react-router-dom'
import { AlertCircle, FolderKanban, Plus, Sparkles } from 'lucide-react'
import { PageHeading } from '@/components/layout/PageHeading'
import { OverviewPanel } from '@/components/nexum/OverviewPanel'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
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
      <PageHeading
        title="Dashboard"
        description={
          activeProject
            ? `Continuity overview for ${activeProject.name}.`
            : 'A single view of project continuity and evidence health.'
        }
      />

      {projectsLoading ? (
        <div className="flex justify-center rounded-xl border border-border bg-surface py-16">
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
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>
                <Link
                  to={`/projects/${activeProject.id}`}
                  className="transition-colors hover:text-primary"
                >
                  {activeProject.name}
                </Link>
              </CardTitle>
              <CardDescription>
                {activeProject.description ?? 'No description yet.'}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-6 text-xs text-muted">
              <span className="font-mono">
                {activeProject.recordCount} {activeProject.recordCount === 1 ? 'record' : 'records'}
              </span>
              <Link
                to={`/projects/${activeProject.id}`}
                className="font-medium text-primary transition-colors hover:text-primary-hover"
              >
                Open project
              </Link>
            </CardContent>
          </Card>

          {overviewLoading ? (
            <div className="flex justify-center rounded-xl border border-border bg-surface py-12">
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
            <OverviewPanel overview={overview} onOpenRef={openFromActiveProject} />
          ) : null}
        </>
      )}
    </div>
  )
}
