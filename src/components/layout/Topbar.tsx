import { useLocation } from 'react-router-dom'
import { UserRound } from 'lucide-react'
import { useProjects } from '@/hooks/useProjects'
import { useWorkspace } from '@/hooks/useWorkspace'
import { getPageTitle } from '@/lib/navigation'

export function Topbar() {
  const { pathname } = useLocation()
  const title = getPageTitle(pathname)
  const { workspace } = useWorkspace()
  const { projects, activeProjectId, setActiveProjectId, loading } = useProjects()

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-border bg-bg px-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-2 text-sm">
        <span className="hidden truncate text-muted sm:inline">
          {workspace?.name ?? 'Workspace'}
        </span>
        <span aria-hidden className="hidden text-muted sm:inline">
          /
        </span>
        <span className="truncate font-medium text-text">{title}</span>
      </div>

      <div className="flex items-center gap-3">
        <select
          aria-label="Active project"
          value={activeProjectId ?? ''}
          onChange={(event) => setActiveProjectId(event.target.value)}
          disabled={loading || projects.length === 0}
          className="h-9 max-w-[11rem] truncate rounded-lg border border-border bg-surface-2 px-2 text-sm text-text transition-colors focus:border-primary disabled:cursor-not-allowed disabled:opacity-60"
        >
          {projects.length === 0 ? (
            <option value="">No projects</option>
          ) : (
            projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))
          )}
        </select>

        <div
          aria-label="Account avatar placeholder"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-surface-2 text-muted"
        >
          <UserRound aria-hidden className="h-4 w-4" />
        </div>
      </div>
    </header>
  )
}
