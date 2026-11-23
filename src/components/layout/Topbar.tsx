import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { HelpCircle, Menu, Search } from 'lucide-react'
import { useProjects } from '@/hooks/useProjects'
import { useWorkspace } from '@/hooks/useWorkspace'
import { getPageTitle } from '@/lib/navigation'
import { ProfileMenu } from '@/components/layout/ProfileMenu'
import { CommandPalette } from '@/components/layout/CommandPalette'

interface TopbarProps {
  onMenuClick: () => void
}

export function Topbar({ onMenuClick }: TopbarProps) {
  const { pathname } = useLocation()
  const { workspace } = useWorkspace()
  const { projects, activeProject, activeProjectId, setActiveProjectId, loading } = useProjects()
  const [paletteOpen, setPaletteOpen] = useState(false)

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteOpen(true)
      }
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [])

  const title = getPageTitle(pathname)

  // Build breadcrumb segments
  const breadcrumb: { label: string; to?: string }[] = []
  breadcrumb.push({ label: workspace?.name ?? 'Workspace', to: '/' })
  if (pathname.startsWith('/projects/') && activeProject) {
    breadcrumb.push({ label: 'Projects', to: '/projects' })
    breadcrumb.push({ label: activeProject.name })
  } else if (pathname !== '/') {
    breadcrumb.push({ label: title })
  }

  return (
    <>
      <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b border-border bg-bg px-4 sm:px-6">
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Open navigation"
          className="rounded-lg p-2 text-muted transition-colors hover:bg-surface-2 hover:text-text lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-sm sm:flex">
          {breadcrumb.map((seg, idx) => (
            <span key={idx} className="flex items-center gap-1.5">
              {idx > 0 && <span className="text-muted">/</span>}
              {seg.to ? (
                <Link to={seg.to} className="truncate text-muted transition-colors hover:text-text">
                  {seg.label}
                </Link>
              ) : (
                <span className="truncate font-medium text-text">{seg.label}</span>
              )}
            </span>
          ))}
        </nav>

        {/* Search */}
        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className="ml-auto flex h-9 w-full max-w-xs items-center gap-2 rounded-lg border border-border bg-surface-2 px-3 text-sm text-muted transition-colors hover:border-primary sm:max-w-sm"
        >
          <Search className="h-4 w-4 shrink-0" />
          <span className="flex-1 truncate text-left">Search anything...</span>
          <kbd className="hidden rounded border border-border bg-surface px-1.5 py-0.5 text-[10px] font-medium text-muted sm:inline">
            ⌘K
          </kbd>
        </button>

        {/* Project switcher chip */}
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

        <button
          type="button"
          aria-label="Help"
          className="rounded-lg p-2 text-muted transition-colors hover:bg-surface-2 hover:text-text"
        >
          <HelpCircle className="h-5 w-5" />
        </button>

        <ProfileMenu />
      </header>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </>
  )
}
