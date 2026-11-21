import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  FileOutput,
  FolderKanban,
  RotateCcw,
  SearchCheck,
} from 'lucide-react'
import { PageHeading } from '@/components/layout/PageHeading'
import { OverviewPanel } from '@/components/nexum/OverviewPanel'
import { RecordTable } from '@/components/nexum/RecordTable'
import { SourceList } from '@/components/nexum/SourceList'
import { UploadPanel } from '@/components/nexum/UploadPanel'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Modal } from '@/components/ui/Modal'
import { Spinner } from '@/components/ui/Spinner'
import { useProjectOverview } from '@/hooks/useProjectOverview'
import { useProjectSources } from '@/hooks/useProjectSources'
import { useProjects } from '@/hooks/useProjects'
import { useRecordPreview } from '@/hooks/useRecordPreview'
import { useToast } from '@/hooks/useToast'
import { getApiErrorMessage } from '@/lib/api/client'
import { resetDemo } from '@/lib/api/demo'
import { getProject } from '@/lib/api/projects'
import { deleteSource } from '@/lib/api/sources'
import { DEMO_PROJECT } from '@/lib/demo/shopsphere'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { ProjectRow, SourceRow } from '@/types/database'

type TabKey = 'overview' | 'records' | 'findings' | 'outputs'

const TABS: { key: TabKey; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'records', label: 'Records' },
  { key: 'findings', label: 'Findings' },
  { key: 'outputs', label: 'Outputs' },
]

interface ProjectSnapshot {
  projectId: string
  project: ProjectRow | null
  error: string | null
}

export default function ProjectDetail() {
  const { projectId = '' } = useParams<{ projectId: string }>()
  const { openRecord } = useRecordPreview()
  const { refresh: refreshProjects } = useProjects()
  const { toast } = useToast()

  const [snapshot, setSnapshot] = useState<ProjectSnapshot | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const [tab, setTab] = useState<TabKey>('overview')
  const [resetOpen, setResetOpen] = useState(false)
  const [resetting, setResetting] = useState(false)

  useEffect(() => {
    if (!projectId) {
      return
    }

    let active = true

    void (async () => {
      try {
        const project = await getProject(projectId)

        if (active) {
          setSnapshot({ projectId, project, error: null })
        }
      } catch (error) {
        if (active) {
          setSnapshot({
            projectId,
            project: null,
            error: getApiErrorMessage(error),
          })
        }
      }
    })()

    return () => {
      active = false
    }
  }, [projectId, reloadToken])

  const project = snapshot?.projectId === projectId ? snapshot.project : null
  const projectLoading = snapshot?.projectId !== projectId
  const projectError = snapshot?.projectId === projectId ? snapshot.error : null

  const {
    overview,
    loading: overviewLoading,
    error: overviewError,
    refresh: refreshOverview,
  } = useProjectOverview(project?.id ?? null)

  const {
    sources,
    loading: sourcesLoading,
    error: sourcesError,
    refresh: refreshSources,
  } = useProjectSources(project?.id ?? null)

  const isDemo = project?.name === DEMO_PROJECT.name

  const handleImported = () => {
    refreshOverview()
    refreshSources()
    refreshProjects()
  }

  const handleDeleteSource = async (source: SourceRow) => {
    if (!project) {
      return
    }

    try {
      const result = await deleteSource(source.id, project.id)
      toast({
        title: 'Source deleted',
        description: `${source.file_name ?? source.name} and ${result.deletedRecords} records removed.`,
      })
      handleImported()
    } catch (error) {
      toast({
        title: 'Could not delete the source',
        description: getApiErrorMessage(error),
        variant: 'error',
      })
    }
  }

  const retryProject = () => {
    setSnapshot(null)
    setReloadToken((token) => token + 1)
  }

  const handleResetDemo = async () => {
    if (!project) {
      return
    }

    setResetting(true)

    try {
      const result = await resetDemo(project.id)
      setResetOpen(false)
      refreshOverview()
      refreshSources()
      refreshProjects()
      toast({
        title: 'Demo data reset',
        description: `${result.deleted} records removed. The project is still here.`,
      })
    } catch (error) {
      toast({
        title: 'Could not reset the demo',
        description: getApiErrorMessage(error),
        variant: 'error',
      })
    } finally {
      setResetting(false)
    }
  }

  return (
    <div className="space-y-6">
      <Link
        to="/projects"
        className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-text"
      >
        <ArrowLeft aria-hidden className="h-4 w-4" />
        Projects
      </Link>

      {projectLoading ? (
        <div className="flex justify-center rounded-xl border border-border bg-surface py-16">
          <Spinner label="Loading project" />
        </div>
      ) : projectError ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
            <AlertCircle aria-hidden className="h-6 w-6 text-evidence-conflicting" />
            <div className="space-y-1">
              <p className="text-sm font-medium text-text">Project could not be loaded</p>
              <p className="mx-auto max-w-md text-sm text-muted">{projectError}</p>
            </div>
            <Button variant="secondary" onClick={retryProject}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : !project ? (
        <EmptyState
          icon={FolderKanban}
          title="Project not found"
          description="This project does not exist, or it belongs to another account."
          action={
            <Link
              to="/projects"
              className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-text transition-colors hover:bg-surface-2"
            >
              Back to projects
            </Link>
          }
        />
      ) : (
        <>
          <PageHeading
            title={project.name}
            description={project.description ?? 'No description yet.'}
            action={
              isDemo ? (
                <Button variant="secondary" onClick={() => setResetOpen(true)}>
                  <RotateCcw aria-hidden className="h-4 w-4" />
                  Reset demo
                </Button>
              ) : undefined
            }
          />

          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            <span>Created {formatDate(project.created_at)}</span>
            {isDemo && <Badge variant="accent">Demo project</Badge>}
          </div>

          <div
            role="tablist"
            aria-label="Project sections"
            className="flex gap-1 border-b border-border"
          >
            {TABS.map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                id={`project-tab-${item.key}`}
                aria-selected={tab === item.key}
                aria-controls={`project-panel-${item.key}`}
                onClick={() => setTab(item.key)}
                className={cn(
                  '-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors',
                  tab === item.key
                    ? 'border-primary text-text'
                    : 'border-transparent text-muted hover:text-text',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div
            role="tabpanel"
            id={`project-panel-${tab}`}
            aria-labelledby={`project-tab-${tab}`}
            className="space-y-6"
          >
            {tab === 'findings' ? (
              <EmptyState
                icon={SearchCheck}
                title="No findings yet"
                description="Findings will appear here once records and claims are analysed."
              />
            ) : tab === 'outputs' ? (
              <EmptyState
                icon={FileOutput}
                title="No outputs yet"
                description="Generated docs and handovers will appear here."
              />
            ) : overview ? (
              <>
                {tab === 'overview' && (
                  <OverviewPanel
                    overview={overview}
                    onOpenRef={(refId) => openRecord(refId, project.id)}
                  />
                )}

                {tab === 'records' && (
                  <div className="space-y-8">
                    <section className="space-y-3">
                      <div>
                        <h2 className="text-base font-semibold text-text">Upload files</h2>
                        <p className="text-sm text-muted">
                          Markdown, JSON and CSV files become normalised records.
                        </p>
                      </div>
                      <UploadPanel
                        projectId={project.id}
                        existingRefIds={new Set(overview.records.map((record) => record.refId))}
                        onImported={handleImported}
                      />
                    </section>

                    <RecordTable
                      records={overview.records}
                      sourceNames={
                        new Map(
                          sources.map((source) => [source.id, source.file_name ?? source.name]),
                        )
                      }
                      onOpen={(refId) => openRecord(refId, project.id)}
                    />

                    <SourceList
                      sources={sources}
                      loading={sourcesLoading}
                      error={sourcesError}
                      onRetry={refreshSources}
                      onDelete={handleDeleteSource}
                    />
                  </div>
                )}
              </>
            ) : overviewLoading ? (
              <div className="flex justify-center rounded-xl border border-border bg-surface py-12">
                <Spinner label="Loading project data" />
              </div>
            ) : overviewError ? (
              <Card>
                <CardContent className="flex flex-col items-center gap-4 py-10 text-center">
                  <AlertCircle aria-hidden className="h-6 w-6 text-evidence-conflicting" />
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-text">
                      Project data could not be loaded
                    </p>
                    <p className="mx-auto max-w-md text-sm text-muted">{overviewError}</p>
                  </div>
                  <Button variant="secondary" onClick={refreshOverview}>
                    Try again
                  </Button>
                </CardContent>
              </Card>
            ) : null}
          </div>

          <Modal
            open={resetOpen}
            onClose={() => setResetOpen(false)}
            title="Reset demo data"
            size="sm"
            footer={
              <>
                <Button variant="ghost" onClick={() => setResetOpen(false)}>
                  Cancel
                </Button>
                <Button variant="danger" onClick={handleResetDemo} loading={resetting}>
                  Reset demo
                </Button>
              </>
            }
          >
            <p className="text-sm text-muted">
              This removes the <span className="font-mono text-text">demo-seed</span> source and its
              records from <span className="font-medium text-text">{project.name}</span>. Records
              from other sources are not touched, and the project itself stays.
            </p>
          </Modal>
        </>
      )}
    </div>
  )
}
