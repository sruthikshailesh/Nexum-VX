import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BookOpen,
  Clock3,
  CornerDownLeft,
  FileText,
  FolderKanban,
  Search,
  type LucideIcon,
} from 'lucide-react'
import { useProjects } from '@/hooks/useProjects'
import { useScrollLock } from '@/hooks/useScrollLock'
import { useWorkspace } from '@/hooks/useWorkspace'
import { getApiErrorMessage } from '@/lib/api/client'
import { searchProjects, searchRecords, type SearchRecordResult } from '@/lib/api/search'
import { navItems } from '@/lib/navigation'
import { isTopOverlay, popOverlay, pushOverlay } from '@/lib/overlayStack'
import { pushRecent, readRecent } from '@/lib/recent'
import { Kbd } from '@/components/ui/Kbd'
import { cn } from '@/lib/utils'

interface CommandPaletteProps {
  open: boolean
  onClose: () => void
}

type ItemKind = 'recent' | 'page' | 'project' | 'record'

interface PaletteItem {
  id: string
  kind: ItemKind
  label: string
  hint?: string
  run: () => void
}

interface SearchSnapshot {
  query: string
  projects: { id: string; name: string }[]
  records: SearchRecordResult[]
  error: string | null
}

const EMPTY_SNAPSHOT: SearchSnapshot = { query: '', projects: [], records: [], error: null }

const KIND_LABEL: Record<ItemKind, string> = {
  recent: 'Recent',
  page: 'Pages',
  project: 'Projects',
  record: 'Records',
}

const KIND_ICON: Record<ItemKind, LucideIcon> = {
  recent: Clock3,
  page: BookOpen,
  project: FolderKanban,
  record: FileText,
}

/** Bold the matching run inside a label without breaking the string order. */
function Highlighted({ text, query }: { text: string; query: string }) {
  if (!query) return <>{text}</>

  const index = text.toLowerCase().indexOf(query.toLowerCase())

  if (index < 0) return <>{text}</>

  return (
    <>
      {text.slice(0, index)}
      <mark className="rounded-sm bg-primary-fill px-0.5 text-text">
        {text.slice(index, index + query.length)}
      </mark>
      {text.slice(index + query.length)}
    </>
  )
}

function IconTile({ icon: Icon, active }: { icon: LucideIcon; active: boolean }): ReactNode {
  return (
    <span
      className={cn(
        'flex h-7 w-7 shrink-0 items-center justify-center rounded-sm border transition-colors duration-120',
        active
          ? 'border-primary-border bg-primary-fill text-primary'
          : 'border-border bg-surface-2 text-text-faint',
      )}
    >
      <Icon aria-hidden className="h-3.5 w-3.5" />
    </span>
  )
}

/** Mounted only while open, so every opening starts from a clean palette. */
export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  if (!open) return null
  return <CommandPaletteDialog onClose={onClose} />
}

function CommandPaletteDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const { workspace } = useWorkspace()
  const { projects, setActiveProjectId } = useProjects()

  const [query, setQuery] = useState('')
  const [snapshot, setSnapshot] = useState<SearchSnapshot>(EMPTY_SNAPSHOT)
  const [highlighted, setHighlighted] = useState(0)
  const recent = useMemo(() => readRecent(), [])

  const requestId = useRef(0)
  const inputRef = useRef<HTMLInputElement>(null)

  const trimmed = query.trim()
  // Results belong to the query that produced them; anything else is stale.
  const current = snapshot.query === trimmed
  const error = current ? snapshot.error : null
  const loading = Boolean(trimmed) && !current

  const overlayRef = useRef<string | null>(null)

  useScrollLock(true, 'command-palette')

  useEffect(() => {
    inputRef.current?.focus()
    const id = pushOverlay()
    overlayRef.current = id
    return () => popOverlay(id)
  }, [])

  // Debounced remote search for projects and records.
  useEffect(() => {
    if (!trimmed || !workspace) return

    const id = ++requestId.current
    const projectNames = new Map(projects.map((project) => [project.id, project.name]))

    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const [foundProjects, foundRecords] = await Promise.all([
            searchProjects(workspace.id, trimmed),
            searchRecords(
              projects.map((project) => project.id),
              projectNames,
              trimmed,
            ),
          ])
          if (id !== requestId.current) return
          setSnapshot({ query: trimmed, projects: foundProjects, records: foundRecords, error: null })
        } catch (searchError) {
          console.error('[command palette] search failed', searchError)
          if (id !== requestId.current) return
          setSnapshot({
            query: trimmed,
            projects: [],
            records: [],
            error: getApiErrorMessage(searchError),
          })
        }
      })()
    }, 220)

    return () => window.clearTimeout(timer)
  }, [trimmed, workspace, projects])

  const items = useMemo<PaletteItem[]>(() => {
    const lower = trimmed.toLowerCase()
    // Results belong to the query that produced them; anything else is stale.
    const remoteProjects = snapshot.query === trimmed ? snapshot.projects : []
    const records = snapshot.query === trimmed ? snapshot.records : []

    const go = (path: string) => {
      navigate(path)
      onClose()
    }

    const recentItems: PaletteItem[] = trimmed
      ? []
      : recent.map((entry) => ({
          id: `recent:${entry.kind}:${entry.id}`,
          kind: 'recent',
          label: entry.label,
          hint: entry.kind === 'project' ? 'Project' : 'Record',
          run: () => {
            if (entry.projectId) setActiveProjectId(entry.projectId)
            pushRecent({
              id: entry.id,
              kind: entry.kind,
              label: entry.label,
              hint: entry.hint,
              to: entry.to,
              projectId: entry.projectId,
            })
            go(entry.to)
          },
        }))

    const pages: PaletteItem[] = navItems
      .filter((item) => !lower || item.label.toLowerCase().includes(lower))
      .map((item) => ({
        id: `page:${item.to}`,
        kind: 'page',
        label: item.label,
        run: () => go(item.to),
      }))

    const projectList = trimmed
      ? remoteProjects
      : projects.slice(0, 5).map((project) => ({ id: project.id, name: project.name }))

    const projectItems: PaletteItem[] = projectList.map((project) => ({
      id: `project:${project.id}`,
      kind: 'project',
      label: project.name,
      hint: 'Project',
      run: () => {
        pushRecent({
          id: project.id,
          kind: 'project',
          label: project.name,
          hint: 'Project',
          to: `/projects/${project.id}`,
          projectId: project.id,
        })
        setActiveProjectId(project.id)
        go(`/projects/${project.id}`)
      },
    }))

    const recordItems: PaletteItem[] = records.map((record) => {
      const to = `/knowledge?ref=${encodeURIComponent(record.refId)}`
      return {
        id: `record:${record.id}`,
        kind: 'record',
        label: `${record.refId} · ${record.title}`,
        hint: record.projectName || undefined,
        run: () => {
          pushRecent({
            id: record.id,
            kind: 'record',
            label: `${record.refId} · ${record.title}`,
            hint: record.projectName || undefined,
            to,
            projectId: record.projectId,
          })
          setActiveProjectId(record.projectId)
          go(to)
        },
      }
    })

    return [...recentItems, ...pages, ...projectItems, ...recordItems]
  }, [trimmed, snapshot, projects, navigate, onClose, setActiveProjectId, recent])

  // Clamp the highlight to the current result set without an effect.
  const activeIndex = items.length === 0 ? 0 : Math.min(highlighted, items.length - 1)

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      if (overlayRef.current && !isTopOverlay(overlayRef.current)) {
        return
      }
      onClose()
      return
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setHighlighted(items.length ? (activeIndex + 1) % items.length : 0)
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setHighlighted(items.length ? (activeIndex - 1 + items.length) % items.length : 0)
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      items[activeIndex]?.run()
    }
  }

  let lastKind: ItemKind | null = null

  return (
    <div className="fixed inset-0 z-palette flex items-start justify-center px-4 pt-[12vh]">
      <button
        type="button"
        aria-label="Close search"
        onClick={onClose}
        className="absolute inset-0 bg-scrim backdrop-blur-[6px]"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="relative w-full max-w-[640px] animate-modal-in overflow-hidden rounded-lg border border-border-strong bg-surface-2 shadow-e3"
      >
        <div className="flex items-center gap-2 border-b border-border px-4">
          <Search aria-hidden className="h-4 w-4 shrink-0 text-text-faint" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setHighlighted(0)
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search pages, projects and records…"
            aria-label="Search pages, projects and records"
            className="h-12 w-full bg-transparent text-sm text-text placeholder:text-text-faint focus:outline-none"
          />
          {loading && (
            <span className="shrink-0 text-micro uppercase tracking-wide text-text-faint">
              Searching
            </span>
          )}
        </div>

        <div className="max-h-[52vh] overflow-y-auto p-2">
          {error && <p className="px-3 py-2 text-small text-evidence-conflicting">{error}</p>}

          {items.length === 0 && !loading && (
            <p className="px-3 py-8 text-center text-sm text-text-muted">
              {trimmed ? 'No matches found.' : 'Start typing to search.'}
            </p>
          )}

          {items.map((item, index) => {
            const Icon = KIND_ICON[item.kind]
            const showHeading = item.kind !== lastKind
            const active = activeIndex === index
            lastKind = item.kind
            return (
              <div key={item.id}>
                {showHeading && (
                  <p className="eyebrow px-3 pb-1 pt-2">{KIND_LABEL[item.kind]}</p>
                )}
                <button
                  type="button"
                  onClick={item.run}
                  onMouseEnter={() => setHighlighted(index)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-sm px-2 py-1.5 text-left text-sm transition-colors duration-120',
                    active ? 'bg-primary-fill text-text' : 'text-text-muted hover:bg-surface-3',
                  )}
                >
                  <IconTile icon={Icon} active={active} />
                  <span className="min-w-0 flex-1 truncate">
                    <Highlighted text={item.label} query={trimmed} />
                  </span>
                  {item.hint && (
                    <span className="shrink-0 truncate text-micro text-text-faint">
                      {item.hint}
                    </span>
                  )}
                  {active && <CornerDownLeft aria-hidden className="h-3.5 w-3.5 shrink-0" />}
                </button>
              </div>
            )
          })}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-2 text-micro text-text-faint">
          <span className="flex items-center gap-1.5">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd>
            navigate
            <Kbd>↵</Kbd>
            open
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>esc</Kbd>
            close
          </span>
        </div>
      </div>
    </div>
  )
}
