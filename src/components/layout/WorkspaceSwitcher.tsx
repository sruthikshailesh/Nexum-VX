import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, ChevronUp, Plus, Settings as SettingsIcon } from 'lucide-react'
import { useOverlayLayer } from '@/hooks/useOverlayLayer'
import { useToast } from '@/hooks/useToast'
import { useWorkspace } from '@/hooks/useWorkspace'
import { useProjects } from '@/hooks/useProjects'
import { listWorkspaceConflictFlags } from '@/lib/api/findings'
import { getApiErrorMessage } from '@/lib/api/client'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Select } from '@/components/ui/Select'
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
  const triggerRef = useRef<HTMLButtonElement>(null)
  const isTopLayer = useOverlayLayer(open)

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

  // Close on outside click; move focus into the menu when it opens.
  useEffect(() => {
    if (!open) return

    const handler = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    document.addEventListener('mousedown', handler)
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()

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

  // Keyboard handling: arrows cycle, Enter activates, Escape closes, Tab is trapped.
  useEffect(() => {
    if (!open) return

    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        // Escape closes only the topmost overlay, then focus returns to the trigger.
        if (!isTopLayer()) return
        setOpen(false)
        triggerRef.current?.focus()
        return
      }

      if (event.key === 'Tab') {
        const items = menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]')
        if (!items || items.length === 0) return

        const first = items[0]
        const last = items[items.length - 1]

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
        return
      }

      const itemCount = workspaces.length + 2 // create + settings
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        setHighlighted((value) => (value + 1) % itemCount)
      } else if (event.key === 'ArrowUp') {
        event.preventDefault()
        setHighlighted((value) => (value - 1 + itemCount) % itemCount)
      } else if (event.key === 'Enter') {
        event.preventDefault()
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
  }, [open, highlighted, workspaces, navigate, handleSwitch, isTopLayer])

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

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        title={collapsed ? workspace?.name : undefined}
        className={cn(
          'flex w-full items-center gap-2.5 rounded-sm px-2 py-2 text-left transition-colors duration-120',
          collapsed ? 'justify-center' : '',
          open ? 'bg-surface-2' : 'hover:bg-surface-2',
        )}
      >
        <Avatar name={workspace?.name ?? 'Workspace'} handle={workspace?.id} size="md" />
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-text">
                {workspace?.name ?? 'Workspace'}
              </span>
              <span className="block truncate text-micro text-text-faint">
                {workspace?.kind === 'team' ? 'Team workspace' : 'Personal workspace'}
              </span>
            </span>
            <ChevronUp
              aria-hidden
              className={cn(
                'h-4 w-4 shrink-0 text-text-faint transition-transform duration-180 ease-nexum',
                !open && 'rotate-180',
              )}
            />
          </>
        )}
      </button>

      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="Switch workspace"
          className="absolute bottom-full left-0 z-dropdown mb-2 max-h-[60vh] w-[264px] origin-bottom animate-pop-in overflow-y-auto rounded-md border border-border-strong bg-surface-3 p-2 shadow-e2"
        >
          <p className="eyebrow px-2 py-1.5 text-text-muted">Switch workspace</p>
          <div className="space-y-0.5">
            {workspaces.map((entry, index) => {
              const isCurrent = entry.id === workspace?.id
              const hasConflict = conflictFlags.has(entry.id)
              return (
                <button
                  key={entry.id}
                  type="button"
                  role="menuitem"
                  onClick={() => handleSwitch(entry.id)}
                  onMouseEnter={() => setHighlighted(index)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-sm px-2 py-2 text-left text-sm transition-colors duration-120',
                    highlighted === index
                      ? 'bg-primary-fill text-text'
                      : 'text-text-muted hover:bg-surface-2 hover:text-text',
                  )}
                >
                  <Avatar name={entry.name} handle={entry.id} size="sm" />
                  <span className="min-w-0 flex-1 truncate text-text">{entry.name}</span>
                  {hasConflict && (
                    <span
                      className="h-2 w-2 shrink-0 rounded-full bg-gold"
                      aria-label="Pending conflicts"
                    />
                  )}
                  {isCurrent && <Check aria-hidden className="h-3.5 w-3.5 shrink-0 text-primary" />}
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
            onMouseEnter={() => setHighlighted(workspaces.length)}
            className={cn(
              'flex w-full items-center gap-2.5 rounded-sm px-2 py-2 text-left text-sm text-text-muted transition-colors duration-120 hover:bg-surface-2 hover:text-text',
              highlighted === workspaces.length && 'bg-surface-2 text-text',
            )}
          >
            <Plus aria-hidden className="h-4 w-4" />
            Create workspace
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              navigate('/settings')
              setOpen(false)
            }}
            onMouseEnter={() => setHighlighted(workspaces.length + 1)}
            className={cn(
              'flex w-full items-center gap-2.5 rounded-sm px-2 py-2 text-left text-sm text-text-muted transition-colors duration-120 hover:bg-surface-2 hover:text-text',
              highlighted === workspaces.length + 1 && 'bg-surface-2 text-text',
            )}
          >
            <SettingsIcon aria-hidden className="h-4 w-4" />
            Workspace settings
          </button>
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create workspace"
        description="Workspaces keep projects and their evidence separate."
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              loading={creating}
              disabled={!newName.trim()}
              onClick={() => void handleCreate()}
            >
              Create
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Input
            label="Name"
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            placeholder="e.g. ShopSphere"
          />
          <Select
            label="Kind"
            value={newKind}
            onChange={(value) => setNewKind(value === 'team' ? 'team' : 'personal')}
            options={[
              { value: 'personal', label: 'Personal' },
              { value: 'team', label: 'Team' },
            ]}
          />
        </div>
      </Modal>
    </div>
  )
}
