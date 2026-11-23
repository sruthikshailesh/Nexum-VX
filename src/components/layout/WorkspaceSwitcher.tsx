import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronUp, Plus, Settings as SettingsIcon } from 'lucide-react'
import { useToast } from '@/hooks/useToast'
import { useWorkspace } from '@/hooks/useWorkspace'
import { useProjects } from '@/hooks/useProjects'
import { listWorkspaceConflictFlags } from '@/lib/api/findings'
import { getApiErrorMessage } from '@/lib/api/client'
import { cn } from '@/lib/utils'

interface WorkspaceSwitcherProps {
  collapsed: boolean
}

export function WorkspaceSwitcher({ collapsed }: WorkspaceSwitcherProps) {
  const { workspaces, workspace, switchWorkspace, createWorkspace } = useWorkspace()
  const { refresh: refreshProjects } = useProjects()
  const { toast } = useToast()
  const navigate = useNavigate()

  const [open, setOpen] = useState(false)
  const [highlighted, setHighlighted] = useState(0)
  const [createOpen, setCreateOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [newKind, setNewKind] = useState<'personal' | 'team'>('personal')
  const [creating, setCreating] = useState(false)
  const [conflictFlags, setConflictFlags] = useState<Set<string>>(new Set())

  const containerRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  // Load conflict flags when menu opens.
  useEffect(() => {
    if (!open) return
    let active = true
    void (async () => {
      try {
        const flags = await listWorkspaceConflictFlags(workspaces.map((w) => w.id))
        if (active) setConflictFlags(flags)
      } catch (flagsError) {
        console.error('[workspace switcher] could not load conflict flags', flagsError)
        if (active) {
          toast({
            title: 'Could not check workspace conflicts',
            description: getApiErrorMessage(flagsError),
            variant: 'error',
          })
        }
      }
    })()
    return () => {
      active = false
    }
  }, [open, workspaces, toast, workspaces.length])

  // Close on outside click.
  useEffect(() => {
    if (!open) return
    const handler = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  const handleSwitch = useCallback(
    (id: string) => {
      if (id === workspace?.id) {
        setOpen(false)
        return
      }
      switchWorkspace(id)
      refreshProjects()
      const target = workspaces.find((w) => w.id === id)
      toast({ title: 'Workspace switched', description: target?.name ?? 'Workspace' })
      setOpen(false)
    },
    [workspace?.id, switchWorkspace, refreshProjects, workspaces, toast],
  )

  // Keyboard handling.
  useEffect(() => {
    if (!open) return
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        return
      }
      const itemCount = workspaces.length + 2 // create + settings
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        setHighlighted((h) => (h + 1) % itemCount)
      } else if (event.key === 'ArrowUp') {
        event.preventDefault()
        setHighlighted((h) => (h - 1 + itemCount) % itemCount)
      } else if (event.key === 'Enter') {
        event.preventDefault()
        // Map highlighted index to action
        if (highlighted < workspaces.length) {
          handleSwitch(workspaces[highlighted].id)
        } else if (highlighted === workspaces.length) {
          setCreateOpen(true)
          setOpen(false)
        } else {
          navigate('/settings')
          setOpen(false)
        }
      }
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [open, highlighted, workspaces, navigate, handleSwitch])

  const handleCreate = async () => {
    if (!newName.trim()) return
    setCreating(true)
    try {
      await createWorkspace(newName.trim(), newKind)
      refreshProjects()
      toast({ title: 'Workspace created', description: newName.trim() })
      setCreateOpen(false)
      setNewName('')
      setNewKind('personal')
    } catch (error) {
      toast({
        title: 'Could not create workspace',
        description: error instanceof Error ? error.message : 'Unknown error',
        variant: 'error',
      })
    } finally {
      setCreating(false)
    }
  }

  const initial = (workspace?.name ?? 'W').trim().charAt(0).toUpperCase()

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        title={collapsed ? workspace?.name : undefined}
        className={cn(
          'flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors hover:bg-surface-2',
          collapsed && 'justify-center',
        )}
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 font-semibold text-primary">
          {initial}
        </span>
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-text">{workspace?.name ?? 'Workspace'}</span>
              <span className="block truncate text-[10px] text-muted">
                {workspace?.kind === 'team' ? 'Team workspace' : 'Personal workspace'}
              </span>
            </span>
            <ChevronUp className="h-4 w-4 shrink-0 text-muted" />
          </>
        )}
      </button>

      {open && (
        <div
          ref={menuRef}
          role="menu"
          className="absolute bottom-full left-0 z-50 mb-2 w-[260px] rounded-xl border border-border bg-surface-2 p-2 shadow-lg"
        >
          <p className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-muted">
            Switch workspace
          </p>
          <div className="space-y-0.5">
            {workspaces.map((w, idx) => {
              const isCurrent = w.id === workspace?.id
              const hasConflict = conflictFlags.has(w.id)
              return (
                <button
                  key={w.id}
                  type="button"
                  role="menuitem"
                  onClick={() => handleSwitch(w.id)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-sm transition-colors',
                    highlighted === idx ? 'bg-surface text-text' : 'text-muted hover:bg-surface hover:text-text',
                  )}
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/15 text-xs font-semibold text-primary">
                    {w.name.trim().charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-text">{w.name}</span>
                  {hasConflict && (
                    <span className="h-2 w-2 shrink-0 rounded-full bg-accent" aria-label="Pending conflicts" />
                  )}
                  {isCurrent && (
                    <span className="shrink-0 text-primary" aria-hidden>
                      ✓
                    </span>
                  )}
                </button>
              )
            })}
          </div>
          <div className="my-1 border-t border-border" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setCreateOpen(true)
              setOpen(false)
            }}
            className={cn(
              'flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-sm text-muted transition-colors hover:bg-surface hover:text-text',
              highlighted === workspaces.length && 'bg-surface text-text',
            )}
          >
            <Plus className="h-4 w-4" />
            Create workspace
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              navigate('/settings')
              setOpen(false)
            }}
            className={cn(
              'flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-sm text-muted transition-colors hover:bg-surface hover:text-text',
              highlighted === workspaces.length + 1 && 'bg-surface text-text',
            )}
          >
            <SettingsIcon className="h-4 w-4" />
            Workspace settings
          </button>
        </div>
      )}

      {/* Create workspace modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button type="button" aria-label="Close" onClick={() => setCreateOpen(false)} className="absolute inset-0 bg-scrim" />
          <div role="dialog" aria-modal="true" className="relative w-full max-w-md rounded-xl border border-border bg-surface p-5">
            <h2 className="text-base font-semibold text-text">Create workspace</h2>
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Name</label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm text-text focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Kind</label>
                <select
                  value={newKind}
                  onChange={(e) => setNewKind(e.target.value as 'personal' | 'team')}
                  className="h-9 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm text-text focus:border-primary focus:outline-none"
                >
                  <option value="personal">Personal</option>
                  <option value="team">Team</option>
                </select>
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg border border-border bg-surface-2 px-3 py-1.5 text-sm text-text"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreate}
                disabled={creating || !newName.trim()}
                className="rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-bg disabled:opacity-60"
              >
                {creating ? 'Creating…' : 'Create'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
