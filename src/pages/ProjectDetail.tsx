import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { FolderKanban } from 'lucide-react'
import { ClaimsTab } from '@/components/project/ClaimsTab'
import { FindingsTab } from '@/components/project/FindingsTab'
import { MapTab } from '@/components/project/MapTab'
import { OutputsTab } from '@/components/project/OutputsTab'
import { OverviewTab } from '@/components/project/OverviewTab'
import { ProjectHeader } from '@/components/project/ProjectHeader'
import { ProjectStats } from '@/components/project/ProjectStats'
import { ProjectTabs } from '@/components/project/ProjectTabs'
import { projectTabPath, resolveProjectTab, type ProjectTabKey } from '@/lib/projectTabs'
import { RecordsTab } from '@/components/project/RecordsTab'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { Skeleton } from '@/components/ui/Skeleton'
import { PageContainer } from '@/components/layout/PageLayout'
import { useAuth } from '@/hooks/useAuth'
import { useCachedResource } from '@/hooks/useCachedResource'
import { useProjects } from '@/hooks/useProjects'
import { useRecordPreview } from '@/hooks/useRecordPreview'
import { useToast } from '@/hooks/useToast'
import { useWorkspace } from '@/hooks/useWorkspace'
import { cacheKeys } from '@/lib/api/cache'
import { getApiErrorMessage } from '@/lib/api/client'
import { runAnalysis } from '@/lib/api/analysis'
import { resetDemo } from '@/lib/api/demo'
import { getProject, getProjectSummary, type ProjectSummaryData } from '@/lib/api/projects'
import { useWorkspaceFacts } from '@/hooks/useWorkspaceFacts'
import { pushRecent } from '@/lib/sidebar/recents'
import { DEMO_PROJECT } from '@/lib/demo/shopsphere'
import type { ProjectRow, RecordType } from '@/types/database'

interface ProjectSnapshot {
  projectId: string
  project: ProjectRow | null
  error: string | null
}

export default function ProjectDetail() {
  const { projectId = '' } = useParams<{ projectId: string }>()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { workspace } = useWorkspace()
  const {
    projects,
    refresh: refreshProjects,
    setActiveProjectId,
    patchProject,
  } = useProjects()
  const { openRecord } = useRecordPreview()
  const { toast } = useToast()

  const [snapshot, setSnapshot] = useState<ProjectSnapshot | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const [version, setVersion] = useState(0)
  const [running, setRunning] = useState(false)
  const [recordTypeFilter, setRecordTypeFilter] = useState<RecordType | null>(null)
  const [compactVisible, setCompactVisible] = useState(false)

  const sentinelRef = useRef<HTMLDivElement>(null)
  const workspaceRef = useRef<string | null>(workspace?.id ?? null)

  const tab = resolveProjectTab(pathname, projectId)

  useEffect(() => {
    if (!projectId) {
      return
    }

    let active = true

    void (async () => {
      try {
        const project = await getProject(projectId)

        if (!active) {
          return
        }

        setSnapshot({ projectId, project, error: null })

        if (project) {
          setActiveProjectId(project.id)
        }
      } catch (error) {
        console.error('[project] load failed', error)

        if (active) {
          setSnapshot({ projectId, project: null, error: getApiErrorMessage(error) })
        }
      }
    })()

    return () => {
      active = false
    }
  }, [projectId, reloadToken, setActiveProjectId])

  // Switching workspace while inside a project leaves the project page.
  useEffect(() => {
    const current = workspace?.id ?? null

    if (!current) {
      return
    }

    const previous = workspaceRef.current
    workspaceRef.current = current

    if (previous && previous !== current) {
      navigate('/projects')
    }
  }, [workspace?.id, navigate])

  // Show the compact sticky header once the full header scrolls past the topbar.
  const projectLoaded = snapshot?.projectId === projectId ? snapshot.project : null

  useEffect(() => {
    if (!projectLoaded) return
    pushRecent(window.localStorage, { userId: user?.id ?? null, workspaceId: workspace?.id ?? null }, {
      kind: 'project',
      id: projectLoaded.id,
      projectId: projectLoaded.id,
      label: projectLoaded.name,
      to: `/projects/${projectLoaded.id}`,
    })
  }, [projectLoaded, user?.id, workspace?.id])

  useEffect(() => {
    const node = sentinelRef.current

    if (!node) {
      return
    }

    const observer = new IntersectionObserver(
      ([entry]) => setCompactVisible(!entry.isIntersecting),
      { rootMargin: '-64px 0px 0px 0px' },
    )

    observer.observe(node)

    return () => observer.disconnect()
  }, [projectLoaded?.id])

  const loadSummary = useCallback(
    () => getProjectSummary(projectId),
    [projectId],
  )
  const summaryResource = useCachedResource<ProjectSummaryData>(
    projectId ? cacheKeys.summary(projectId) : null,
    loadSummary,
    'Project summary',
  )
  const summary = summaryResource.data
  const refreshSummary = summaryResource.refresh

  const factsResource = useWorkspaceFacts(projects)
  const projectFacts = factsResource.data?.find((facts) => facts.id === projectId) ?? null

  const goToTab = useCallback(
    (next: ProjectTabKey) => {
      navigate(projectTabPath(projectId, next))
    },
    [navigate, projectId],
  )

  const handleRunAnalysis = useCallback(async () => {
    if (!projectId || running) {
      return
    }

    setRunning(true)

    try {
      const result = await runAnalysis(projectId)
      toast({
        title: 'Analysis complete',
        description: `${result.counts.created} new, ${result.counts.updated} updated, ${result.counts.resolved} resolved findings.`,
      })
      setVersion((value) => value + 1)
      refreshSummary()
    } catch (error) {
      console.error('[project] analysis failed', error)
      toast({
        title: 'Analysis failed',
        description: getApiErrorMessage(error),
        variant: 'error',
      })
    } finally {
      setRunning(false)
    }
  }, [projectId, running, toast, refreshSummary])

  const handleResetDemo = useCallback(async () => {
    if (!projectId) {
      return
    }

    const result = await resetDemo(projectId)
    toast({
      title: 'Demo data reset',
      description: `${result.deleted} records removed. The project is still here.`,
    })
    setVersion((value) => value + 1)
    refreshSummary()
    refreshProjects()
  }, [projectId, refreshProjects, refreshSummary, toast])

  const handleProjectChanged = useCallback(
    (updated: ProjectRow) => {
      setSnapshot({ projectId: updated.id, project: updated, error: null })
      // Header, back link, switcher, breadcrumb and projects list all read the
      // updated row immediately; the refetch then confirms it.
      patchProject({ id: updated.id, name: updated.name, description: updated.description })
      refreshProjects()
    },
    [patchProject, refreshProjects],
  )

  const handleDeleted = useCallback(() => {
    refreshProjects()
    navigate('/projects')
  }, [navigate, refreshProjects])

  const handleDataChanged = useCallback(() => {
    setVersion((value) => value + 1)
    refreshSummary()
    refreshProjects()
  }, [refreshProjects, refreshSummary])

  const openRecordsForType = useCallback(
    (type: RecordType) => {
      setRecordTypeFilter(type)
      navigate(projectTabPath(projectId, 'records'))
    },
    [navigate, projectId],
  )

  const openRef = useCallback(
    (refId: string) => {
      if (projectId) {
        openRecord(refId, projectId)
      }
    },
    [openRecord, projectId],
  )

  const projectLoading = snapshot?.projectId !== projectId
  const projectError = snapshot?.projectId === projectId ? snapshot.error : null
  const project = projectLoaded
  const belongsToWorkspace = !workspace || !project || project.workspace_id === workspace.id

  if (projectLoading && !projectError) {
    return (
      <div className="motion-crossfade space-y-6" role="status" aria-label="Loading project">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
        <Skeleton className="h-64" />
      </div>
    )
  }

  if (projectError) {
    return (
      <ErrorState
        title="Project could not be loaded"
        message={projectError}
        onRetry={() => {
          setSnapshot(null)
          setReloadToken((token) => token + 1)
        }}
      />
    )
  }

  if (!project || !belongsToWorkspace) {
    return (
      <EmptyState
        icon={FolderKanban}
        illustration="projects"
        title="Project not found"
        description="This project does not exist, or it belongs to another workspace."
        action={
          <Link
            to="/projects"
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-text transition-colors hover:bg-surface-2"
          >
            Back to projects
          </Link>
        }
      />
    )
  }

  const isDemo = project.name === DEMO_PROJECT.name
  const recordCount = summary?.recordTotal ?? 0

  return (
    <PageContainer>
      <ProjectHeader
        project={project}
        isDemo={isDemo}
        recordCount={recordCount}
        running={running}
        analysisAvailable
        onRunAnalysis={() => void handleRunAnalysis()}
        onProjectChanged={handleProjectChanged}
        onDeleted={handleDeleted}
        onResetDemo={handleResetDemo}
      />

      <ProjectStats
        projectId={projectId}
        summary={summary}
        loading={summaryResource.loading}
      />

      <div ref={sentinelRef} aria-hidden className="h-px" />

      {compactVisible && (
        <div className="sticky top-16 z-sticky -mx-4 border-y border-border bg-bg/95 px-4 backdrop-blur sm:-mx-6 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-text">
              {project.name}
            </span>
            <span className="shrink-0 text-xs text-muted tabular-nums">
              {summary ? `${summary.recordTotal} records` : ''}
            </span>
          </div>
          <ProjectTabs
            projectId={projectId}
            active={tab}
            idPrefix="compact-project-tab"
            compact
          />
        </div>
      )}

      <ProjectTabs projectId={projectId} active={tab} />

      <div
        key={`${tab}:${version}:${recordTypeFilter ?? 'all'}`}
        role="tabpanel"
        id={`project-panel-${tab}`}
        aria-labelledby={`project-tab-${tab}`}
        className="motion-crossfade space-y-6"
      >
        {tab === 'overview' && (
          <OverviewTab
            projectId={projectId}
            summary={summary}
            summaryLoading={summaryResource.loading}
            summaryError={summaryResource.error}
            onRetrySummary={summaryResource.refresh}
            running={running}
            analysisAvailable
            onRunAnalysis={() => void handleRunAnalysis()}
            onNavigate={goToTab}
            onOpenRecords={openRecordsForType}
            onOpenRef={openRef}
            facts={projectFacts}
            factsLoading={factsResource.loading}
            factsError={factsResource.error}
            onRetryFacts={factsResource.refresh}
          />
        )}

        {tab === 'records' && (
          <RecordsTab
            projectId={projectId}
            initialType={recordTypeFilter}
            typeCounts={summary?.typeCounts ?? null}
            onOpenRef={openRef}
            onDataChanged={handleDataChanged}
          />
        )}

        {tab === 'findings' && (
          <FindingsTab
            projectId={projectId}
            summary={summary}
            latestRun={summary?.latestRun ?? null}
            analysisAvailable
            running={running}
            onRunAnalysis={() => void handleRunAnalysis()}
            onReviewed={refreshSummary}
          />
        )}

        {tab === 'claims' && <ClaimsTab projectId={projectId} />}
        {tab === 'map' && <MapTab projectId={projectId} onOpenRef={openRef} />}
        {tab === 'outputs' && <OutputsTab projectId={projectId} />}
      </div>
    </PageContainer>
  )
}
