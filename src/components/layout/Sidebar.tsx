import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileText,
  FolderKanban,
  HelpCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Scale,
  Search,
  SearchCheck,
  Settings,
  Upload,
  Zap,
} from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { useProjects } from '@/hooks/useProjects'
import { useToast } from '@/hooks/useToast'
import { useWorkspace } from '@/hooks/useWorkspace'
import { useRecordPreview } from '@/hooks/useRecordPreview'
import { useLoadDemo } from '@/hooks/useLoadDemo'
import { countFindingsByState, countPendingConflicting, totalFindings } from '@/lib/api/findings'
import { createProject, updateProject } from '@/lib/api/projects'
import { detectProjectDecisions } from '@/lib/api/decisions'
import { getApiErrorMessage } from '@/lib/api/client'
import {
  addPin,
  movePin,
  readPins,
  removePin,
} from '@/lib/sidebar/pins'
import {
  clearRecents,
  pushRecent,
  readRecents,
} from '@/lib/sidebar/recents'
import type { SidebarPin, SidebarRecent } from '@/lib/sidebar/types'
import {
  readSectionState,
  writeSectionState,
} from '@/lib/sidebar/sections'
import { formatRelativeTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Textarea } from '@/components/ui/Textarea'
import { Tooltip } from '@/components/ui/Tooltip'
import { WorkspaceSwitcher } from '@/components/layout/WorkspaceSwitcher'
import { StateLegend } from '@/components/nexum/StateLegend'
import { RecordChip } from '@/components/nexum/RecordChip'
import { navItems } from '@/lib/navigation'

interface SidebarProps {
  collapsed: boolean
  onToggleCollapsed: () => void
  mobileOpen: boolean
  onCloseMobile: () => void
  onOpenCommandPalette?: () => void
}

const PIN_ICONS = {
  project: FolderKanban,
  finding: SearchCheck,
  decision: Scale,
  document: FileText,
  record: FileText,
} as const

function kindIcon(kind: SidebarPin['kind']) {
  return PIN_ICONS[kind as keyof typeof PIN_ICONS]
}

function itemTo(item: SidebarPin | SidebarRecent): string | null {
  if (item.kind === 'project') return `/projects/${item.id}`
  if (item.kind === 'finding') return `/findings/${item.id}`
  if (item.kind === 'decision') return `/decisions?d=${item.id}`
  if (item.kind === 'document' && item.projectId) return `/projects/${item.projectId}/outputs/${item.id}`
  return null
}

export function Sidebar({
  collapsed,
  onToggleCollapsed,
  mobileOpen,
  onCloseMobile,
  onOpenCommandPalette,
}: SidebarProps) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { user } = useAuth()
  const { workspace } = useWorkspace()
  const projectsContext = useProjects()
  const { projects, activeProjectId, setActiveProjectId, loading: projectsLoading } = projectsContext
  const { toast } = useToast()
  const { openRecord } = useRecordPreview()
  const { load: loadDemo, loading: demoLoading } = useLoadDemo()

  const scope = useMemo(
    () => ({ userId: user?.id ?? null, workspaceId: workspace?.id ?? null }),
    [user?.id, workspace?.id],
  )

  const [aboutOpen, setAboutOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [createName, setCreateName] = useState('')
  const [createDescription, setCreateDescription] = useState('')
  const [createError, setCreateError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [renameTarget, setRenameTarget] = useState<{ id: string; name: string } | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [renaming, setRenaming] = useState(false)

  const [pins, setPins] = useState<SidebarPin[]>([])
  const [recents, setRecents] = useState<SidebarRecent[]>([])
  const [sections, setSections] = useState(() => readSectionState(window.localStorage))

  const [conflictCounts, setConflictCounts] = useState<Record<string, number>>({})
  const [findingCounts, setFindingCounts] = useState<Record<string, number>>({})

  const desktopNavRef = useRef<HTMLElement>(null)
  const [indicatorTop, setIndicatorTop] = useState<number | null>(null)

  useEffect(() => {
    let active = true
    void (async () => {
      const nextPins = readPins(window.localStorage, scope)
      const nextRecents = readRecents(window.localStorage, scope)
      if (active) {
        setPins(nextPins)
        setRecents(nextRecents)
      }
    })()
    return () => {
      active = false
    }
  }, [scope])

  useEffect(() => {
    let active = true
    void (async () => {
      const entries = await Promise.all(
        projects.map(async (project) => {
          try {
            const [pending, findings] = await Promise.all([
              countPendingConflicting(project.id),
              countFindingsByState(project.id),
            ])
            return [project.id, pending, totalFindings(findings)] as const
          } catch {
            return [project.id, 0, 0] as const
          }
        }),
      )
      if (!active) return
      const conflicts: Record<string, number> = {}
      const findings: Record<string, number> = {}
      for (const [id, pending, total] of entries) {
        conflicts[id] = pending
        findings[id] = total
      }
      setConflictCounts(conflicts)
      setFindingCounts(findings)
    })()
    return () => {
      active = false
    }
  }, [projects])

  useEffect(() => {
    const nav = desktopNavRef.current
    const active = nav?.querySelector<HTMLElement>('a[aria-current="page"]')
    if (!nav || !active) {
      setIndicatorTop(null)
      return
    }
    setIndicatorTop(active.offsetTop + active.offsetHeight / 2)
  }, [pathname, collapsed])

  const toggleSection = useCallback(
    (section: 'pinned' | 'projects' | 'recents') => {
      setSections((current) => {
        const next = { ...current, [section]: !current[section] }
        writeSectionState(window.localStorage, next)
        return next
      })
    },
    [],
  )

  const handlePin = useCallback(
    (item: Omit<SidebarPin, 'ts'> & { ts?: number }) => {
      setPins(addPin(window.localStorage, scope, item))
      toast({ title: 'Pinned to sidebar', duration: 2000 })
    },
    [scope, toast],
  )

  const handleUnpin = useCallback(
    (kind: SidebarPin['kind'], id: string) => {
      setPins(removePin(window.localStorage, scope, kind, id))
    },
    [scope],
  )

  const handleMovePin = useCallback(
    (kind: SidebarPin['kind'], id: string, direction: 'up' | 'down') => {
      setPins(movePin(window.localStorage, scope, kind, id, direction))
    },
    [scope],
  )

  const openItem = useCallback(
    (item: SidebarPin | SidebarRecent) => {
      if (item.kind === 'project' && !projects.some((project) => project.id === item.id)) {
        toast({ title: 'This item is no longer available', variant: 'error' })
        return
      }

      if (item.projectId && item.projectId !== activeProjectId) {
        setActiveProjectId(item.projectId)
      }

      const nextRecents = pushRecent(window.localStorage, scope, {
        kind: item.kind,
        id: item.id,
        projectId: item.projectId,
        label: item.label,
        to: itemTo(item) ?? undefined,
      })
      setRecents(nextRecents)

      if (item.kind === 'project') {
        navigate(`/projects/${item.id}`)
      } else if (item.kind === 'finding') {
        navigate(`/findings/${item.id}`)
      } else if (item.kind === 'decision') {
        navigate(`/decisions?d=${item.id}`)
      } else if (item.kind === 'document' && item.projectId) {
        navigate(`/projects/${item.projectId}/outputs/${item.id}`)
      } else if (item.kind === 'record') {
        if (item.projectId) openRecord(item.id, item.projectId)
      }

      onCloseMobile()
    },
    [activeProjectId, navigate, onCloseMobile, openRecord, projects, scope, setActiveProjectId, toast],
  )

  const handleCreateProject = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = createName.trim()
    if (!trimmed) {
      setCreateError('Give the project a name.')
      return
    }
    if (!workspace) {
      toast({ title: 'Workspace not ready', variant: 'error' })
      return
    }

    setCreating(true)
    try {
      const project = await createProject(workspace.id, { name: trimmed, description: createDescription })
      setCreateOpen(false)
      setCreateName('')
      setCreateDescription('')
      setCreateError(null)
      setActiveProjectId(project.id)
      projectsContext.refresh()
      toast({ title: 'Project created', description: trimmed })
    } catch (error) {
      toast({ title: 'Could not create the project', description: getApiErrorMessage(error), variant: 'error' })
    } finally {
      setCreating(false)
    }
  }

  const handleRenameProject = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!renameTarget) return
    const trimmed = renameValue.trim()
    if (!trimmed) return
    setRenaming(true)
    try {
      const updated = await updateProject(renameTarget.id, { name: trimmed })
      projectsContext.patchProject({ id: updated.id, name: updated.name })
      toast({ title: 'Project renamed', description: trimmed })
      setRenameTarget(null)
    } catch (error) {
      toast({ title: 'Could not rename the project', description: getApiErrorMessage(error), variant: 'error' })
    } finally {
      setRenaming(false)
    }
  }

  const handleRunAnalysis = () => {
    if (!activeProjectId) return
    navigate(`/projects/${activeProjectId}`)
    toast({ title: 'Open a project to run analysis', duration: 2000 })
  }

  const handleDetectDecisions = async () => {
    if (!activeProjectId) {
      navigate('/decisions')
      return
    }
    try {
      await detectProjectDecisions(activeProjectId)
      toast({ title: 'Decisions detected', variant: 'success' })
    } catch (error) {
      toast({ title: 'Could not detect decisions', description: getApiErrorMessage(error), variant: 'error' })
    } finally {
      navigate('/decisions')
    }
  }

  const workspaceConflictCount = projects.reduce(
    (total, project) => total + (conflictCounts[project.id] ?? 0),
    0,
  )

  const renderNav = (isCollapsed: boolean) => (
    <nav ref={desktopNavRef} aria-label="Main navigation" className="relative flex flex-col gap-0.5">
      {!isCollapsed && indicatorTop !== null && (
        <span
          aria-hidden
          className="absolute left-0 h-6 w-[3px] -translate-y-1/2 rounded-full bg-gold transition-[top] duration-[var(--motion-spring)] ease-spring"
          style={{ top: indicatorTop }}
        />
      )}
      <p className={cn('eyebrow px-2 pb-1 pt-1', isCollapsed && 'sr-only')}>Navigation</p>
      {navItems.map((item) => {
        const Icon = item.icon
        const isActivePath = item.to === '/' ? pathname === '/' : pathname.startsWith(item.to)
        const badge =
          item.to === '/findings' ? workspaceConflictCount : item.badge
        const isSoon = item.to === '/ask'
        const link = (
          <NavLink
            to={isSoon ? '#' : item.to}
            end={item.to === '/'}
            onClick={(event) => {
              if (isSoon) {
                event.preventDefault()
                return
              }
              onCloseMobile()
            }}
            aria-current={isActivePath ? 'page' : undefined}
            className={cn(
              'relative flex h-9 w-full items-center rounded-sm text-sm font-medium transition-colors duration-120',
              isCollapsed ? 'justify-center' : 'gap-3 px-3',
              isActivePath
                ? 'bg-primary-fill text-primary'
                : 'text-text-muted hover:bg-surface-2 hover:text-text',
              isSoon && 'cursor-default opacity-60',
            )}
          >
            <Icon aria-hidden className={cn('h-4 w-4 shrink-0', isActivePath ? 'text-primary' : 'text-text-faint')} />
            {!isCollapsed && <span className="truncate">{item.label}</span>}
            {!isCollapsed && badge ? (
              <span className="tabular ml-auto rounded-full bg-gold-soft px-2 py-0.5 text-micro font-semibold text-gold">
                {badge > 99 ? '99+' : badge}
              </span>
            ) : null}
            {!isCollapsed && isSoon ? (
              <span className="ml-auto rounded-full border border-border bg-surface-2 px-2 py-0.5 text-nano font-medium text-text-faint">
                Soon
              </span>
            ) : null}
          </NavLink>
        )

        if (!isCollapsed) {
          return <div key={item.to} className="w-full">{link}</div>
        }

        return (
          <Tooltip key={item.to} content={item.label} side="right" triggerClassName="w-full">
            {link}
          </Tooltip>
        )
      })}
    </nav>
  )

  const renderPinned = () => (
    <section className="space-y-1">
      <button
        type="button"
        onClick={() => toggleSection('pinned')}
        className="flex w-full items-center justify-between px-2 py-1.5"
        aria-expanded={sections.pinned}
      >
        <span className="eyebrow">Pinned</span>
        <ChevronDown className={cn('h-3.5 w-3.5 text-text-faint transition-transform duration-180', !sections.pinned && '-rotate-90')} />
      </button>
      <div
        className={cn(
          'grid transition-[grid-template-rows,opacity] duration-200 ease-nexum',
          sections.pinned ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
        )}
      >
        <div className="overflow-hidden">
          {pins.length === 0 ? (
            <p className="px-2 py-2 text-fine text-text-faint">
              Pin projects, findings or documents for quick access.
            </p>
          ) : (
            <ul
              className="space-y-0.5"
              onKeyDown={(event) => {
                const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[data-pin-row]'))
                const index = items.indexOf(document.activeElement as HTMLElement)
                if (event.key === 'ArrowDown' && index >= 0) {
                  event.preventDefault()
                  items[Math.min(index + 1, items.length - 1)]?.focus()
                } else if (event.key === 'ArrowUp' && index >= 0) {
                  event.preventDefault()
                  items[Math.max(index - 1, 0)]?.focus()
                }
              }}
            >
              {pins.map((pin, index) => {
                const Icon = kindIcon(pin.kind)
                const available = pin.kind !== 'project' || projects.some((project) => project.id === pin.id)
                return (
                  <li key={`${pin.kind}:${pin.id}`} className="group relative">
                    <div className="flex h-9 items-center gap-3 rounded-sm px-2 text-sm">
                      <button
                        type="button"
                        data-pin-row
                        onClick={() => openItem(pin)}
                        className={cn(
                          'flex min-w-0 flex-1 items-center gap-3 rounded-sm text-left transition-colors duration-120',
                          available
                            ? 'text-text-muted hover:text-text'
                            : 'text-text-faint',
                        )}
                        title={available ? pin.label : 'No longer available'}
                      >
                        <Icon aria-hidden className="h-4 w-4 shrink-0 text-text-faint" />
                        <span className="truncate">{pin.label}</span>
                        {!available && (
                          <span className="ml-1 shrink-0 text-nano text-text-faint">Unavailable</span>
                        )}
                      </button>
                      <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity duration-120 group-hover:opacity-100 group-focus-within:opacity-100">
                        <button
                          type="button"
                          aria-label="Move up"
                          disabled={index === 0}
                          onClick={() => handleMovePin(pin.kind, pin.id, 'up')}
                          className="rounded-sm p-1 text-text-faint hover:text-text disabled:opacity-30"
                        >
                          <ChevronLeft aria-hidden className="h-3.5 w-3.5 rotate-90" />
                        </button>
                        <button
                          type="button"
                          aria-label="Move down"
                          disabled={index === pins.length - 1}
                          onClick={() => handleMovePin(pin.kind, pin.id, 'down')}
                          className="rounded-sm p-1 text-text-faint hover:text-text disabled:opacity-30"
                        >
                          <ChevronLeft aria-hidden className="h-3.5 w-3.5 -rotate-90" />
                        </button>
                        <button
                          type="button"
                          aria-label="Unpin"
                          onClick={() => handleUnpin(pin.kind, pin.id)}
                          onKeyDown={(event) => {
                            if (event.key === 'Delete') {
                              event.preventDefault()
                              handleUnpin(pin.kind, pin.id)
                            }
                          }}
                          className="rounded-sm p-1 text-text-faint hover:text-evidence-conflicting"
                        >
                          <PinOff aria-hidden className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  )

  const renderProjects = () => (
    <section className="space-y-1">
      <button
        type="button"
        onClick={() => toggleSection('projects')}
        className="flex w-full items-center justify-between px-2 py-1.5"
        aria-expanded={sections.projects}
      >
        <span className="eyebrow">Projects</span>
        <ChevronDown className={cn('h-3.5 w-3.5 text-text-faint transition-transform duration-180', !sections.projects && '-rotate-90')} />
      </button>
      <div
        className={cn(
          'grid transition-[grid-template-rows,opacity] duration-200 ease-nexum',
          sections.projects ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
        )}
      >
        <div className="overflow-hidden">
          {projectsLoading ? (
            <div className="space-y-1 px-2">
              {[0, 1, 2].map((index) => (
                <div key={index} className="h-9 animate-pulse rounded-sm bg-surface-2" />
              ))}
            </div>
          ) : projects.length === 0 ? (
            <div className="space-y-2 px-2 py-2">
              <p className="text-fine text-text-faint">No projects yet</p>
              <button
                type="button"
                onClick={() => void loadDemo()}
                disabled={demoLoading}
                className="text-fine font-medium text-primary hover:text-primary-hover"
              >
                Load demo project
              </button>
            </div>
          ) : (
            <>
              <ul className="space-y-0.5">
                {projects.slice(0, 6).map((project) => {
                  const pending = conflictCounts[project.id] ?? 0
                  const total = findingCounts[project.id] ?? 0
                  const isActive = project.id === activeProjectId
                  const dotClass =
                    pending > 0
                      ? 'bg-gold'
                      : total > 0
                        ? 'bg-evidence-verified'
                        : 'bg-text-faint'
                  const dotTitle =
                    pending > 0
                      ? 'Pending conflicting findings'
                      : total > 0
                        ? 'Findings reviewed, none pending'
                        : 'No findings yet'
                  return (
                    <li key={project.id} className="group relative">
                      <div
                        className={cn(
                          'flex h-9 items-center gap-3 rounded-sm px-2 text-sm transition-colors duration-120',
                          isActive ? 'bg-primary-fill text-primary' : 'text-text-muted hover:bg-surface-2 hover:text-text',
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setActiveProjectId(project.id)
                            navigate(`/projects/${project.id}`)
                            onCloseMobile()
                          }}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left"
                          title={dotTitle}
                        >
                          <span className={cn('h-2 w-2 shrink-0 rounded-full', dotClass)} aria-label={dotTitle} />
                          <span className="truncate">{project.name}</span>
                        </button>
                        <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity duration-120 group-hover:opacity-100 group-focus-within:opacity-100">
                          <button
                            type="button"
                            aria-label="Pin project"
                            aria-pressed={pins.some((pin) => pin.kind === 'project' && pin.id === project.id)}
                            onClick={() =>
                              pins.some((pin) => pin.kind === 'project' && pin.id === project.id)
                                ? handleUnpin('project', project.id)
                                : handlePin({ kind: 'project', id: project.id, projectId: project.id, label: project.name })
                            }
                            className="rounded-sm p-1 text-text-faint hover:text-primary"
                          >
                            <Pin aria-hidden className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Rename project"
                            onClick={() => {
                              setRenameTarget({ id: project.id, name: project.name })
                              setRenameValue(project.name)
                            }}
                            className="rounded-sm p-1 text-text-faint hover:text-text"
                          >
                            <Pencil aria-hidden className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Open in Projects"
                            onClick={() => navigate('/projects')}
                            className="rounded-sm p-1 text-text-faint hover:text-text"
                          >
                            <ChevronRight aria-hidden className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ul>
              {projects.length > 6 && (
                <Link
                  to="/projects"
                  onClick={onCloseMobile}
                  className="block px-2 py-1.5 text-fine font-medium text-primary hover:text-primary-hover"
                >
                  See all projects
                </Link>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  )

  const renderRecents = () => (
    <section className="space-y-1">
      <div className="flex items-center justify-between px-2 py-1.5">
        <button
          type="button"
          onClick={() => toggleSection('recents')}
          className="flex items-center gap-1"
          aria-expanded={sections.recents}
        >
          <span className="eyebrow">Recents</span>
          <ChevronDown className={cn('h-3.5 w-3.5 text-text-faint transition-transform duration-180', !sections.recents && '-rotate-90')} />
        </button>
        {recents.length > 0 && (
          <button
            type="button"
            onClick={() => setRecents(clearRecents(window.localStorage, scope))}
            className="text-nano font-medium text-text-faint hover:text-text"
            title="Clear recents"
          >
            Clear
          </button>
        )}
      </div>
      <div
        className={cn(
          'grid transition-[grid-template-rows,opacity] duration-200 ease-nexum',
          sections.recents ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
        )}
      >
        <div className="overflow-hidden">
          {recents.length === 0 ? (
            <p className="px-2 py-2 text-fine text-text-faint">Things you open will show up here.</p>
          ) : (
            <ul className="space-y-0.5">
              {recents.map((recent) => {
                const Icon = kindIcon(recent.kind)
                return (
                  <li key={`${recent.kind}:${recent.id}`}>
                    <button
                      type="button"
                      onClick={() => openItem(recent)}
                      title={formatRelativeTime(new Date(recent.ts).toISOString())}
                      className="flex h-9 w-full items-center gap-3 rounded-sm px-2 text-left text-sm text-text-muted transition-colors duration-120 hover:bg-surface-2 hover:text-text"
                    >
                      {recent.kind === 'record' ? (
                        <>
                          <RecordChip refId={recent.id} />
                          <span className="truncate">{recent.label}</span>
                        </>
                      ) : (
                        <>
                          <Icon aria-hidden className="h-4 w-4 shrink-0 text-text-faint" />
                          <span className="truncate">{recent.label}</span>
                        </>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  )

  const content = (isCollapsed: boolean) => (
    <div className="flex h-full flex-col">
      <div
        className={cn(
          'flex h-16 shrink-0 items-center border-b border-border',
          isCollapsed ? 'justify-center px-2' : 'gap-2 px-4',
        )}
      >
        <button
          type="button"
          onClick={() => {
            navigate('/')
            onCloseMobile()
          }}
          className={cn('flex min-w-0 items-center gap-2.5 rounded-sm', !isCollapsed && 'flex-1')}
          aria-label="NEXUM home"
        >
          <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-gold-border bg-surface-2 font-mono text-sm font-medium text-gold">
            N
            <span className="absolute right-1 top-1 h-1 w-1 rounded-full bg-gold" />
          </span>
          {!isCollapsed && (
            <span className="flex min-w-0 flex-col text-left">
              <span className="truncate text-small font-semibold uppercase tracking-[0.24em] text-text">
                NEXUM
              </span>
              <span className="truncate text-nano uppercase tracking-[0.18em] text-text-faint">
                Project Intelligence
              </span>
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Search"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm text-text-muted transition-colors duration-120 hover:bg-surface-2 hover:text-text"
        >
          <Search aria-hidden className="h-4 w-4" />
        </button>

        {!isCollapsed && (
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label="Collapse sidebar"
            aria-expanded
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm text-text-muted transition-colors duration-120 hover:bg-surface-2 hover:text-text"
          >
            <PanelLeftClose aria-hidden className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="relative flex-1 overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-6 bg-gradient-to-b from-surface to-transparent" />
        <div className="h-full overflow-y-auto px-2 py-3">
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className={cn(
                'flex h-9 w-full items-center rounded-sm bg-surface-2 text-sm font-medium text-text transition-colors duration-120 hover:bg-surface-3',
                isCollapsed ? 'justify-center' : 'gap-3 px-3',
              )}
            >
              <Plus aria-hidden className="h-4 w-4 shrink-0 text-primary" />
              {!isCollapsed && <span className="truncate">New project</span>}
            </button>

            {!isCollapsed && activeProjectId && (
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => navigate('/knowledge?upload=1')}
                  className="flex h-9 w-full items-center gap-3 rounded-sm px-3 text-sm text-text-muted transition-colors duration-120 hover:bg-surface-2 hover:text-text"
                >
                  <Upload aria-hidden className="h-4 w-4 shrink-0 text-text-faint" />
                  <span className="truncate">Upload records</span>
                </button>
                <button
                  type="button"
                  onClick={handleRunAnalysis}
                  className="flex h-9 w-full items-center gap-3 rounded-sm px-3 text-sm text-text-muted transition-colors duration-120 hover:bg-surface-2 hover:text-text"
                >
                  <Zap aria-hidden className="h-4 w-4 shrink-0 text-text-faint" />
                  <span className="truncate">Run analysis</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDetectDecisions()}
                  className="flex h-9 w-full items-center gap-3 rounded-sm px-3 text-sm text-text-muted transition-colors duration-120 hover:bg-surface-2 hover:text-text"
                >
                  <SearchCheck aria-hidden className="h-4 w-4 shrink-0 text-text-faint" />
                  <span className="truncate">Detect decisions</span>
                </button>
              </div>
            )}

            {renderNav(isCollapsed)}

            {!isCollapsed && (
              <>
                {renderPinned()}
                {renderProjects()}
                {renderRecents()}
              </>
            )}
          </div>
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-6 bg-gradient-to-t from-surface to-transparent" />
      </div>

      <div className="shrink-0 border-t border-border p-2">
        {!isCollapsed && (
          <div className="space-y-0.5">
            <Link
              to="/settings"
              onClick={onCloseMobile}
              className="flex h-9 w-full items-center gap-3 rounded-sm px-3 text-sm font-medium text-text-muted transition-colors duration-120 hover:bg-surface-2 hover:text-text"
            >
              <Settings aria-hidden className="h-4 w-4 shrink-0 text-text-faint" />
              <span className="truncate">Settings</span>
            </Link>
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className="flex h-9 w-full items-center gap-3 rounded-sm px-3 text-sm font-medium text-text-muted transition-colors duration-120 hover:bg-surface-2 hover:text-text"
            >
              <HelpCircle aria-hidden className="h-4 w-4 shrink-0 text-text-faint" />
              <span className="truncate">Help & Documentation</span>
            </button>
          </div>
        )}
        {isCollapsed && (
          <div className="mb-1 flex flex-col items-center gap-1">
            <Tooltip content="Settings" side="right" triggerClassName="w-full">
              <Link
                to="/settings"
                onClick={onCloseMobile}
                aria-label="Settings"
                className="flex h-9 w-full items-center justify-center rounded-sm text-text-muted transition-colors duration-120 hover:bg-surface-2 hover:text-text"
              >
                <Settings aria-hidden className="h-4 w-4" />
              </Link>
            </Tooltip>
            <Tooltip content="Help & Documentation" side="right" triggerClassName="w-full">
              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                aria-label="Help & Documentation"
                className="flex h-9 w-full items-center justify-center rounded-sm text-text-muted transition-colors duration-120 hover:bg-surface-2 hover:text-text"
              >
                <HelpCircle aria-hidden className="h-4 w-4" />
              </button>
            </Tooltip>
          </div>
        )}
        {isCollapsed ? (
          <Tooltip content={workspace?.name ?? 'Workspace'} side="right" triggerClassName="w-full">
            <div>
              <WorkspaceSwitcher collapsed />
            </div>
          </Tooltip>
        ) : (
          <WorkspaceSwitcher collapsed={false} />
        )}
        {isCollapsed && (
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label="Expand sidebar"
            aria-expanded={false}
            className="mt-1 flex h-9 w-full items-center justify-center rounded-sm text-text-muted transition-colors duration-120 hover:bg-surface-2 hover:text-text"
          >
            <PanelLeftOpen aria-hidden className="h-4 w-4" />
          </button>
        )}
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="New project" description="Name the area of work you want to track." footer={<><Button variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</Button><Button type="submit" form="sidebar-create-project" loading={creating}>Create project</Button></>}>
        <form id="sidebar-create-project" onSubmit={handleCreateProject} noValidate className="space-y-4">
          <Input label="Name" value={createName} onChange={(event) => { setCreateName(event.target.value); setCreateError(null) }} placeholder="Checkout redesign" error={createError ?? undefined} autoFocus />
          <Textarea label="Description" hint="Optional. What this project covers." value={createDescription} onChange={(event) => setCreateDescription(event.target.value)} rows={3} />
        </form>
      </Modal>

      <Modal open={renameTarget !== null} onClose={() => setRenameTarget(null)} title="Rename project" size="sm" footer={<><Button variant="ghost" onClick={() => setRenameTarget(null)}>Cancel</Button><Button type="submit" form="sidebar-rename-project" loading={renaming}>Save name</Button></>}>
        <form id="sidebar-rename-project" onSubmit={handleRenameProject} noValidate className="space-y-3">
          <Input label="Name" value={renameValue} onChange={(event) => setRenameValue(event.target.value)} autoFocus />
        </form>
      </Modal>

      <Modal open={aboutOpen} onClose={() => setAboutOpen(false)} title="About NEXUM" description="NEXUM is a Project Continuity Platform. Evidence states describe how well a claim is supported." size="sm" footer={<Button variant="secondary" size="sm" onClick={() => setAboutOpen(false)}>Close</Button>}>
        <StateLegend />
      </Modal>

      <Modal open={helpOpen} onClose={() => setHelpOpen(false)} title="Help & Documentation" size="sm" footer={<Button variant="secondary" size="sm" onClick={() => setHelpOpen(false)}>Close</Button>}>
        <p className="text-sm text-text-muted">
          Press <span className="font-mono text-text">⌘K</span> or <span className="font-mono text-text">Ctrl K</span> to search pages, projects and records. Esc closes any panel.
        </p>
      </Modal>
    </div>
  )

  return (
    <>
      <aside className={cn('fixed inset-y-0 left-0 z-sidebar hidden flex-col border-r border-border bg-surface transition-[width] duration-280 ease-nexum lg:flex', collapsed ? 'w-[72px]' : 'w-[280px]')}>
        {content(collapsed)}
      </aside>

      <aside className={cn('fixed inset-y-0 left-0 z-drawer flex w-[280px] flex-col border-r border-border bg-surface shadow-e3 transition-transform duration-280 ease-nexum lg:hidden', mobileOpen ? 'translate-x-0' : 'pointer-events-none -translate-x-full')} aria-hidden={!mobileOpen} inert={!mobileOpen}>
        {content(false)}
      </aside>
    </>
  )
}

