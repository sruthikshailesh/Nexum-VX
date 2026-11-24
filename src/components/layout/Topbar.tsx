import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ChevronRight, HelpCircle, Menu, Search } from 'lucide-react'
import { useProjects } from '@/hooks/useProjects'
import { useWorkspace } from '@/hooks/useWorkspace'
import { getPageTitle } from '@/lib/navigation'
import { InboxBell } from '@/components/inbox/InboxBell'
import { ProfileMenu } from '@/components/layout/ProfileMenu'
import { CommandPalette } from '@/components/layout/CommandPalette'
import { Kbd } from '@/components/ui/Kbd'
import { Select } from '@/components/ui/Select'
import { Tooltip } from '@/components/ui/Tooltip'
import { cn } from '@/lib/utils'

interface TopbarProps {
  onMenuClick: () => void
  paletteOpen: boolean
  setPaletteOpen: (open: boolean) => void
}

export function Topbar({ onMenuClick, paletteOpen, setPaletteOpen }: TopbarProps) {
  const { pathname } = useLocation()
  const { workspace } = useWorkspace()
  const { projects, activeProject, activeProjectId, setActiveProjectId, loading } = useProjects()
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteOpen(true)
      }
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [setPaletteOpen])

  // The bottom border only appears once content moves under the bar.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const title = getPageTitle(pathname)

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
      <header
        className={cn(
          'sticky top-0 z-sticky flex h-16 shrink-0 items-center gap-3 border-b px-4 backdrop-blur-md transition-colors duration-180 sm:px-6',
          scrolled ? 'border-border bg-glass' : 'border-transparent bg-glass-soft',
        )}
      >
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Open navigation"
          className="rounded-sm p-2 text-text-muted transition-colors duration-120 hover:bg-surface-2 hover:text-text lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>

        <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1 text-sm sm:flex">
          {breadcrumb.map((segment, index) => (
            <span key={`${segment.label}-${index}`} className="flex min-w-0 items-center gap-1">
              {index > 0 && (
                <ChevronRight aria-hidden className="h-3.5 w-3.5 shrink-0 text-text-faint" />
              )}
              {segment.to ? (
                <Link
                  to={segment.to}
                  className="truncate text-text-muted transition-colors duration-120 hover:text-text"
                >
                  {segment.label}
                </Link>
              ) : (
                <span className="truncate font-medium text-text">{segment.label}</span>
              )}
            </span>
          ))}
        </nav>

        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className="ml-auto flex h-9 w-full min-w-0 max-w-xs items-center gap-2 rounded-sm border border-border bg-glass-soft px-3 text-sm text-text-faint shadow-[inset_0_1px_2px_rgb(0_0_0/0.25)] transition-colors duration-120 hover:border-primary-border hover:text-text-muted sm:max-w-sm"
        >
          <Search aria-hidden className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1 truncate text-left">Search anything…</span>
          <Kbd>⌘K</Kbd>
        </button>

        <Select
          aria-label="Active project"
          value={activeProjectId ?? ''}
          onChange={(value) => setActiveProjectId(value)}
          disabled={loading || projects.length === 0}
          placeholder={projects.length === 0 ? 'No projects' : 'Choose project'}
          options={projects.map((project) => ({ value: project.id, label: project.name }))}
          className="hidden w-44 shrink-0 sm:block"
        />

        <InboxBell />

        <Tooltip content="Help & Documentation" side="bottom">
          <button
            type="button"
            aria-label="Help"
            className="rounded-sm p-2 text-text-muted transition-colors duration-120 hover:bg-surface-2 hover:text-text"
          >
            <HelpCircle className="h-5 w-5" />
          </button>
        </Tooltip>

        <ProfileMenu />
      </header>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </>
  )
}
