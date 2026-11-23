import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { BookOpen, CornerDownLeft, FileText, FolderKanban, Search } from 'lucide-react'
import { useProjects } from '@/hooks/useProjects'
import { useWorkspace } from '@/hooks/useWorkspace'
import { getApiErrorMessage } from '@/lib/api/client'
import { searchProjects, searchRecords, type SearchRecordResult } from '@/lib/api/search'
import { navItems } from '@/lib/navigation'
import { cn } from '@/lib/utils'

interface CommandPaletteProps {
  open: boolean
  onClose: () => void
}

type ItemKind = 'page' | 'project' | 'record'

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
  page: 'Pages',
  project: 'Projects',
  record: 'Records',
}

const KIND_ICON: Record<ItemKind, typeof BookOpen> = {
  page: BookOpen,
  project: FolderKanban,
  record: FileText,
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

  const requestId = useRef(0)

  const trimmed = query.trim()
  // Results belong to the query that produced them; anything else is stale.
  const current = snapshot.query === trimmed
  const error = current ? snapshot.error : null
  const loading = Boolean(trimmed) && !current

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
        setActiveProjectId(project.id)
        go(`/projects/${project.id}`)
      },
    }))

    const recordItems: PaletteItem[] = records.map((record) => ({
      id: `record:${record.id}`,
      kind: 'record',
      label: `${record.refId} · ${record.title}`,
      hint: record.projectName || undefined,
      run: () => {
        setActiveProjectId(record.projectId)
        go(`/knowledge?ref=${encodeURIComponent(record.refId)}`)
      },
    }))

    return [...pages, ...projectItems, ...recordItems]
  }, [trimmed, snapshot, projects, navigate, onClose, setActiveProjectId])

  // Clamp the highlight to the current result set without an effect.
  const activeIndex = items.length === 0 ? 0 : Math.min(highlighted, items.length - 1)

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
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
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]">
      <button
        type="button"
        aria-label="Close search"
        onClick={onClose}
        className="absolute inset-0 bg-scrim"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="relative w-full max-w-xl overflow-hidden rounded-xl border border-border bg-surface shadow-xl"
      >
        <div className="flex items-center gap-2 border-b border-border px-4">
          <Search aria-hidden className="h-4 w-4 shrink-0 text-muted" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setHighlighted(0)
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search pages, projects and records..."
            aria-label="Search pages, projects and records"
            className="h-12 w-full bg-transparent text-sm text-text placeholder:text-muted focus:outline-none"
          />
          {loading && (
            <span className="shrink-0 text-[10px] uppercase tracking-wide text-muted">Searching</span>
          )}
        </div>

        <div className="max-h-[50vh] overflow-y-auto p-2">
          {error && <p className="px-3 py-2 text-xs text-evidence-conflicting">{error}</p>}

          {items.length === 0 && !loading && (
            <p className="px-3 py-6 text-center text-sm text-muted">
              {trimmed ? 'No matches found.' : 'Start typing to search.'}
            </p>
          )}

          {items.map((item, index) => {
            const Icon = KIND_ICON[item.kind]
            const showHeading = item.kind !== lastKind
            lastKind = item.kind
            return (
              <div key={item.id}>
                {showHeading && (
                  <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">
                    {KIND_LABEL[item.kind]}
                  </p>
                )}
                <button
                  type="button"
                  onClick={item.run}
                  onMouseEnter={() => setHighlighted(index)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors',
                    activeIndex === index
                      ? 'bg-surface-2 text-text'
                      : 'text-muted hover:bg-surface-2 hover:text-text',
                  )}
                >
                  <Icon aria-hidden className="h-4 w-4 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {item.hint && (
                    <span className="shrink-0 truncate text-[10px] text-muted">{item.hint}</span>
                  )}
                  {activeIndex === index && (
                    <CornerDownLeft aria-hidden className="h-3.5 w-3.5 shrink-0" />
                  )}
                </button>
              </div>
            )
          })}
        </div>

        <div className="flex items-center justify-between border-t border-border px-4 py-2 text-[10px] text-muted">
          <span>↑ ↓ to navigate · Enter to open</span>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  )
}
