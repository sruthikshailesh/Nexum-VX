import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ChevronDown,
  FileText,
  MoreHorizontal,
  Pin,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Textarea } from '@/components/ui/Textarea'
import { useAuth } from '@/hooks/useAuth'
import { useOverlayLayer } from '@/hooks/useOverlayLayer'
import { useToast } from '@/hooks/useToast'
import { useWorkspace } from '@/hooks/useWorkspace'
import { addPin } from '@/lib/sidebar/pins'
import { getApiErrorMessage } from '@/lib/api/client'
import { deleteProject, updateProject } from '@/lib/api/projects'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { ProjectRow } from '@/types/database'

const NAME_MAX = 80
const DESCRIPTION_MAX = 240

interface ProjectHeaderProps {
  project: ProjectRow
  isDemo: boolean
  recordCount: number
  running: boolean
  analysisAvailable: boolean
  onRunAnalysis: () => void
  onProjectChanged: (project: ProjectRow) => void
  onDeleted: () => void
  onResetDemo: () => Promise<void>
}

export function ProjectHeader({
  project,
  isDemo,
  recordCount,
  running,
  analysisAvailable,
  onRunAnalysis,
  onProjectChanged,
  onDeleted,
  onResetDemo,
}: ProjectHeaderProps) {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { workspace } = useWorkspace()
  const { toast } = useToast()
  const sidebarScope = { userId: user?.id ?? null, workspaceId: workspace?.id ?? null }

  const [menuOpen, setMenuOpen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [renameOpen, setRenameOpen] = useState(false)
  const [descriptionOpen, setDescriptionOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)

  const [name, setName] = useState(project.name)
  const [nameError, setNameError] = useState<string | null>(null)
  const [description, setDescription] = useState(project.description ?? '')
  const [descriptionError, setDescriptionError] = useState<string | null>(null)
  const [confirmName, setConfirmName] = useState('')
  const [saving, setSaving] = useState(false)
  const [resetting, setResetting] = useState(false)

  const menuRef = useRef<HTMLDivElement>(null)
  const menuTriggerRef = useRef<HTMLButtonElement>(null)
  const isTopLayer = useOverlayLayer(menuOpen)

  useEffect(() => {
    if (!menuOpen) {
      return
    }

    const handlePointer = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        setMenuOpen(false)
      }
    }

    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !isTopLayer()) return
      setMenuOpen(false)
      menuTriggerRef.current?.focus()
    }

    document.addEventListener('mousedown', handlePointer)
    document.addEventListener('keydown', handleKey)

    return () => {
      document.removeEventListener('mousedown', handlePointer)
      document.removeEventListener('keydown', handleKey)
    }
  }, [menuOpen, isTopLayer])

  const openRename = () => {
    setName(project.name)
    setNameError(null)
    setMenuOpen(false)
    setRenameOpen(true)
  }

  const openDescription = () => {
    setDescription(project.description ?? '')
    setDescriptionError(null)
    setMenuOpen(false)
    setDescriptionOpen(true)
  }

  const handleRename = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = name.trim()

    if (!trimmed) {
      setNameError('Give the project a name.')
      return
    }

    if (trimmed.length > NAME_MAX) {
      setNameError(`Keep the name under ${NAME_MAX} characters.`)
      return
    }

    setSaving(true)

    try {
      const updated = await updateProject(project.id, { name: trimmed })
      onProjectChanged(updated)
      setRenameOpen(false)
      toast({ title: 'Project renamed', description: trimmed })
    } catch (error) {
      console.error('[project] rename failed', error)
      toast({
        title: 'Could not rename the project',
        description: getApiErrorMessage(error),
        variant: 'error',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleDescription = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = description.trim()

    if (trimmed.length > DESCRIPTION_MAX) {
      setDescriptionError(`Keep the description under ${DESCRIPTION_MAX} characters.`)
      return
    }

    setSaving(true)

    try {
      const updated = await updateProject(project.id, { description: trimmed })
      onProjectChanged(updated)
      setDescriptionOpen(false)
      toast({ title: 'Description updated' })
    } catch (error) {
      console.error('[project] description update failed', error)
      toast({
        title: 'Could not update the description',
        description: getApiErrorMessage(error),
        variant: 'error',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (confirmName.trim() !== project.name) {
      return
    }

    setSaving(true)

    try {
      await deleteProject(project.id)
      setDeleteOpen(false)
      toast({ title: 'Project deleted', description: project.name })
      onDeleted()
    } catch (error) {
      console.error('[project] delete failed', error)
      toast({
        title: 'Could not delete the project',
        description: getApiErrorMessage(error),
        variant: 'error',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleReset = async () => {
    setResetting(true)

    try {
      await onResetDemo()
      setResetOpen(false)
    } catch (error) {
      console.error('[project] demo reset failed', error)
      toast({
        title: 'Could not reset the demo',
        description: getApiErrorMessage(error),
        variant: 'error',
      })
    } finally {
      setResetting(false)
    }
  }

  const openRecords = () => {
    toast({
      title: 'Upload arrives in the next phase',
      description: 'Records and sources already in this project stay available here.',
    })
    navigate('/knowledge?upload=1')
  }

  const descriptionText = project.description ?? ''
  const canExpand = descriptionText.length > 140
  const runDisabled = !analysisAvailable || running || recordCount < 2
  const runHint = !analysisAvailable
    ? 'Analysis arrives in a later phase'
    : recordCount < 2
      ? 'Add at least 2 records to run analysis'
      : undefined

  return (
    <div className="space-y-4">
      <Link
        to="/projects"
        className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-text"
      >
        <ArrowLeft aria-hidden className="h-4 w-4" />
        Projects
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="min-w-0 truncate text-2xl font-semibold tracking-tight text-text">
              {project.name}
            </h1>
            {isDemo && (
              <span className="inline-flex shrink-0 items-center rounded-full border border-primary-border bg-primary-fill px-2.5 py-0.5 text-xs font-medium text-primary">
                Demo project
              </span>
            )}
          </div>

          {descriptionText ? (
            <div className="max-w-2xl space-y-1">
              <p
                className={cn(
                  'text-sm text-muted',
                  !expanded && 'line-clamp-2',
                )}
              >
                {descriptionText}
              </p>
              {canExpand && (
                <button
                  type="button"
                  onClick={() => setExpanded((value) => !value)}
                  aria-expanded={expanded}
                  className="text-xs font-medium text-primary transition-colors hover:text-primary-hover"
                >
                  {expanded ? 'Show less' : 'Show more'}
                </button>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted">No description yet.</p>
          )}

          <p className="text-xs text-muted">Created {formatDate(project.created_at)}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {analysisAvailable && (
            <span title={runHint}>
              <Button onClick={onRunAnalysis} disabled={runDisabled} loading={running}>
                <Play aria-hidden className="h-4 w-4" />
                Run analysis
              </Button>
            </span>
          )}

          <Button variant="secondary" onClick={openRecords}>
            <Plus aria-hidden className="h-4 w-4" />
            Add records
          </Button>

          <Button
            variant="secondary"
            onClick={() => {
              addPin(window.localStorage, sidebarScope, {
                kind: 'project',
                id: project.id,
                projectId: project.id,
                label: project.name,
              })
              toast({ title: 'Pinned to sidebar', duration: 2000 })
            }}
          >
            <Pin aria-hidden className="h-4 w-4" />
            Pin
          </Button>

          <div ref={menuRef} className="relative">
            <Button
              ref={menuTriggerRef}
              variant="secondary"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label="Project actions"
              onClick={() => setMenuOpen((value) => !value)}
            >
              <MoreHorizontal aria-hidden className="h-4 w-4" />
              <ChevronDown aria-hidden className="h-3 w-3" />
            </Button>

            {menuOpen && (
              <div
                role="menu"
                aria-label="Project actions"
                className="absolute right-0 z-dropdown mt-1 w-52 origin-top-right animate-pop-in overflow-hidden rounded-lg border border-border bg-surface shadow-e2"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={openRename}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-muted transition-colors hover:bg-surface-2 hover:text-text"
                >
                  <Pencil aria-hidden className="h-4 w-4" />
                  Rename
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={openDescription}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-muted transition-colors hover:bg-surface-2 hover:text-text"
                >
                  <FileText aria-hidden className="h-4 w-4" />
                  Edit description
                </button>
                {isDemo && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false)
                      setResetOpen(true)
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-muted transition-colors hover:bg-surface-2 hover:text-text"
                  >
                    <RotateCcw aria-hidden className="h-4 w-4" />
                    Reset demo
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false)
                    setConfirmName('')
                    setDeleteOpen(true)
                  }}
                  className="flex w-full items-center gap-2 border-t border-border px-3 py-2 text-left text-sm text-evidence-conflicting transition-colors hover:bg-surface-2"
                >
                  <Trash2 aria-hidden className="h-4 w-4" />
                  Delete project
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <Modal
        open={renameOpen}
        onClose={() => setRenameOpen(false)}
        title="Rename project"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRenameOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="rename-project-form" loading={saving}>
              Save name
            </Button>
          </>
        }
      >
        <form id="rename-project-form" onSubmit={handleRename} noValidate className="space-y-3">
          <Input
            label="Name"
            value={name}
            maxLength={NAME_MAX}
            onChange={(event) => {
              setName(event.target.value)
              setNameError(null)
            }}
            error={nameError ?? undefined}
            hint={`${name.length}/${NAME_MAX}`}
          />
        </form>
      </Modal>

      <Modal
        open={descriptionOpen}
        onClose={() => setDescriptionOpen(false)}
        title="Edit description"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDescriptionOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="describe-project-form" loading={saving}>
              Save description
            </Button>
          </>
        }
      >
        <form
          id="describe-project-form"
          onSubmit={handleDescription}
          noValidate
          className="space-y-3"
        >
          <Textarea
            label="Description"
            rows={4}
            value={description}
            maxLength={DESCRIPTION_MAX}
            onChange={(event) => {
              setDescription(event.target.value)
              setDescriptionError(null)
            }}
            error={descriptionError ?? undefined}
            hint={`${description.length}/${DESCRIPTION_MAX}`}
          />
        </form>
      </Modal>

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset demo data"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setResetOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void handleReset()} loading={resetting}>
              Reset demo
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          This removes the <span className="font-mono text-text">demo-seed</span> source and its
          records from <span className="font-medium text-text">{project.name}</span>. Records from
          other sources are not touched, and the project itself stays.
        </p>
      </Modal>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete project"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => void handleDelete()}
              loading={saving}
              disabled={confirmName.trim() !== project.name}
            >
              Delete project
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-muted">
            <span className="font-medium text-text">{project.name}</span> and all of its records,
            findings and outputs will be permanently deleted. This cannot be undone.
          </p>
          <Input
            label={`Type "${project.name}" to confirm`}
            value={confirmName}
            onChange={(event) => setConfirmName(event.target.value)}
            autoComplete="off"
          />
        </div>
      </Modal>
    </div>
  )
}
