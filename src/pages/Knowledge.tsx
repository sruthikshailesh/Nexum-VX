import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { BookOpen, FolderKanban, Plus, Sparkles } from 'lucide-react'
import { PageHeading } from '@/components/layout/PageHeading'
import { RecordsTab } from '@/components/project/RecordsTab'
import { UploadPanel } from '@/components/nexum/UploadPanel'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Spinner } from '@/components/ui/Spinner'
import { useCachedResource } from '@/hooks/useCachedResource'
import { useLoadDemo } from '@/hooks/useLoadDemo'
import { useProjects } from '@/hooks/useProjects'
import { useRecordPreview } from '@/hooks/useRecordPreview'
import { cacheKeys } from '@/lib/api/cache'
import { getProjectSummary, type ProjectSummaryData } from '@/lib/api/projects'
import { listProjectRefIds } from '@/lib/api/records'
import type { ProjectSummary } from '@/lib/api/projects'

interface KnowledgeWorkspaceProps {
  project: ProjectSummary
  highlight: boolean
  onProjectsChanged: () => void
}

function KnowledgeWorkspace({ project, highlight, onProjectsChanged }: KnowledgeWorkspaceProps) {
  const { openRecord } = useRecordPreview()
  const [version, setVersion] = useState(0)

  const loadSummary = useCallback(() => getProjectSummary(project.id), [project.id])
  const summaryResource = useCachedResource<ProjectSummaryData>(
    cacheKeys.summary(project.id),
    loadSummary,
    'Knowledge base counts',
  )

  const loadRefIds = useCallback(() => listProjectRefIds(project.id), [project.id])
  const refIdsResource = useCachedResource<Set<string>>(
    cacheKeys.refIds(project.id),
    loadRefIds,
    'Project references',
  )

  const handleDataChanged = () => {
    setVersion((value) => value + 1)
    summaryResource.refresh()
    refIdsResource.refresh()
    onProjectsChanged()
  }

  const summary = summaryResource.data

  return (
    <div className="space-y-6">
      <PageHeading
        title="Knowledge Base"
        description={
          summary
            ? `${project.name} · ${summary.recordTotal} ${summary.recordTotal === 1 ? 'record' : 'records'} · ${summary.sourceCount} ${summary.sourceCount === 1 ? 'source' : 'sources'}`
            : `${project.name} · loading counts`
        }
      />

      <section aria-labelledby="upload-heading" className="space-y-3">
        <div className="space-y-1">
          <h2 id="upload-heading" className="text-sm font-semibold text-text">
            Add files
          </h2>
          <p className="text-xs text-muted">
            Markdown, JSON and CSV files are parsed into records that the reconciliation engine can
            read. Raw files are never stored.
          </p>
        </div>

        <UploadPanel
          projectId={project.id}
          existingRefIds={refIdsResource.data ?? new Set<string>()}
          onImported={handleDataChanged}
          highlight={highlight}
        />
      </section>

      <section id="knowledge-records" className="space-y-3 scroll-mt-24">
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-text">Records &amp; sources</h2>
          <p className="text-xs text-muted">
            Everything imported into {project.name}. Open a record to see its evidence trail.
          </p>
        </div>

        <RecordsTab
          key={`knowledge:${version}`}
          projectId={project.id}
          initialType={null}
          typeCounts={summary?.typeCounts ?? null}
          onOpenRef={(refId) => openRecord(refId, project.id)}
          onDataChanged={handleDataChanged}
        />
      </section>
    </div>
  )
}

export default function Knowledge() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const uploadRequested = searchParams.get('upload') === '1'
  const { activeProject, loading, refresh } = useProjects()
  const { load, loading: demoLoading } = useLoadDemo()

  // The highlight lives for a moment, then the query param is removed so a
  // refresh or a deep link does not keep re-triggering it.
  useEffect(() => {
    if (!uploadRequested) {
      return
    }

    const timer = window.setTimeout(() => {
      const next = new URLSearchParams(searchParams)
      next.delete('upload')
      setSearchParams(next, { replace: true })
    }, 2000)

    return () => window.clearTimeout(timer)
  }, [uploadRequested, searchParams, setSearchParams])

  if (loading) {
    return (
      <div className="flex justify-center rounded-xl border border-border bg-surface py-16">
        <Spinner label="Loading your workspace" />
      </div>
    )
  }

  if (!activeProject) {
    return (
      <div className="space-y-6">
        <PageHeading
          title="Knowledge Base"
          description="Upload files and turn them into records the engine can reason about."
        />
        <EmptyState
          icon={FolderKanban}
          illustration="projects"
          title="No project yet"
          description="The knowledge base belongs to a project. Create one, or load the ShopSphere demo to try the uploader with six sample files."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button onClick={load} loading={demoLoading}>
                <Sparkles aria-hidden className="h-4 w-4" />
                Load demo project
              </Button>
              <Button variant="secondary" onClick={() => navigate('/projects')}>
                <Plus aria-hidden className="h-4 w-4" />
                Create project
              </Button>
            </div>
          }
        />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-1.5 text-xs text-muted">
        <BookOpen aria-hidden className="h-3.5 w-3.5" />
        <span>Knowledge base</span>
      </div>
      <KnowledgeWorkspace
        project={activeProject}
        highlight={uploadRequested}
        onProjectsChanged={refresh}
      />
    </div>
  )
}
