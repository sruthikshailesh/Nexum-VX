import { useCallback, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, FolderKanban, Pin, Plus, Sparkles, Trash2 } from 'lucide-react'
import { PageHeading } from '@/components/layout/PageHeading'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Spinner } from '@/components/ui/Spinner'
import { Textarea } from '@/components/ui/Textarea'
import { useAuth } from '@/hooks/useAuth'
import { useLoadDemo } from '@/hooks/useLoadDemo'
import { useProjects } from '@/hooks/useProjects'
import { useToast } from '@/hooks/useToast'
import { useWorkspace } from '@/hooks/useWorkspace'
import { addPin } from '@/lib/sidebar/pins'
import { getApiErrorMessage } from '@/lib/api/client'
import { createProject, deleteProject, type ProjectSummary } from '@/lib/api/projects'
import { formatDate } from '@/lib/format'
import { staggerStyle } from '@/lib/motion'
import { cn } from '@/lib/utils'

export default function Projects() {
  const { projects, activeProjectId, setActiveProjectId, loading, error, refresh } = useProjects()
  const { user } = useAuth()
  const { workspace } = useWorkspace()
  const { toast } = useToast()
  const sidebarScope = { userId: user?.id ?? null, workspaceId: workspace?.id ?? null }
  const { load: loadDemoProject, loading: demoLoading } = useLoadDemo()

  const [createOpen, setCreateOpen] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState<ProjectSummary | null>(null)
  const [deleting, setDeleting] = useState(false)

  const openCreate = useCallback(() => {
    setName('')
    setDescription('')
    setNameError(null)
    setCreateOpen(true)
  }, [setName, setDescription, setNameError, setCreateOpen])

  const closeCreate = useCallback(() => {
    setCreateOpen(false)
  }, [])

  const closeDelete = useCallback(() => {
    setDeleteTarget(null)
  }, [])

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const trimmedName = name.trim()

    if (!trimmedName) {
      setNameError('Give the project a name.')
      return
    }

    if (!workspace) {
      toast({
        title: 'Workspace not ready',
        description: 'Wait a moment for your workspace to load, then try again.',
        variant: 'error',
      })
      return
    }

    setSaving(true)

    try {
      const project = await createProject(workspace.id, {
        name: trimmedName,
        description,
      })

      setCreateOpen(false)
      setActiveProjectId(project.id)
      refresh()
      toast({ title: 'Project created', description: trimmedName })
    } catch (createError) {
      toast({
        title: 'Could not create the project',
        description: getApiErrorMessage(createError),
        variant: 'error',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) {
      return
    }

    setDeleting(true)

    try {
      await deleteProject(deleteTarget.id)
      setDeleteTarget(null)
      refresh()
      toast({ title: 'Project deleted', description: deleteTarget.name })
    } catch (deleteError) {
      toast({
        title: 'Could not delete the project',
        description: getApiErrorMessage(deleteError),
        variant: 'error',
      })
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Projects"
        description="Each project holds the records, claims and findings for one area of work."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={loadDemoProject} loading={demoLoading}>
              <Sparkles aria-hidden className="h-4 w-4" />
              Load demo project
            </Button>
            <Button onClick={openCreate}>
              <Plus aria-hidden className="h-4 w-4" />
              New project
            </Button>
          </div>
        }
      />

      {loading ? (
        <div className="flex justify-center rounded-xl border border-border bg-surface py-16">
          <Spinner label="Loading projects" />
        </div>
      ) : error ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
            <AlertCircle aria-hidden className="h-6 w-6 text-evidence-conflicting" />
            <div className="space-y-1">
              <p className="text-sm font-medium text-text">Projects could not be loaded</p>
              <p className="mx-auto max-w-md text-sm text-muted">{error}</p>
            </div>
            <Button variant="secondary" onClick={refresh}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          illustration="projects"
          title="No projects yet"
          description="Create a project to start tracking continuity for one area of work."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button onClick={loadDemoProject} loading={demoLoading}>
                <Sparkles aria-hidden className="h-4 w-4" />
                Load demo project
              </Button>
              <Button variant="secondary" onClick={openCreate}>
                <Plus aria-hidden className="h-4 w-4" />
                New project
              </Button>
            </div>
          }
        />
      ) : (
        <div className="motion-stagger grid gap-4 sm:grid-cols-2">
          {projects.map((project, index) => (
            <Card
              key={project.id}
              style={staggerStyle(index)}
              className={cn(
                'flex flex-col',
                project.id === activeProjectId ? 'border-primary' : undefined,
              )}
            >
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <CardTitle className="truncate">
                        <Link
                          to={`/projects/${project.id}`}
                          onClick={() => setActiveProjectId(project.id)}
                          className="transition-colors hover:text-primary"
                        >
                          {project.name}
                        </Link>
                      </CardTitle>
                      {project.id === activeProjectId && <Badge variant="primary">Active</Badge>}
                    </div>
                    <CardDescription>
                      {project.description ?? 'No description yet.'}
                    </CardDescription>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Pin ${project.name} to sidebar`}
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
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Delete ${project.name}`}
                    onClick={() => setDeleteTarget(project)}
                  >
                    <Trash2 aria-hidden className="h-4 w-4" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="flex-1" />
              <CardFooter className="justify-between text-xs text-muted">
                <span className="tabular font-mono">
                  {project.recordCount} {project.recordCount === 1 ? 'record' : 'records'}
                </span>
                <span>Created {formatDate(project.createdAt)}</span>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={closeCreate}
        title="New project"
        description="Name the area of work you want to track."
        footer={
          <>
            <Button variant="ghost" onClick={closeCreate}>
              Cancel
            </Button>
            <Button type="submit" form="create-project-form" loading={saving}>
              Create project
            </Button>
          </>
        }
      >
        <form id="create-project-form" onSubmit={handleCreate} noValidate className="space-y-4">
          <Input
            label="Name"
            value={name}
            onChange={(event) => {
              setName(event.target.value)
              setNameError(null)
            }}
            placeholder="Checkout redesign"
            error={nameError ?? undefined}
            autoFocus
          />
          <Textarea
            label="Description"
            hint="Optional. What this project covers."
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={3}
            placeholder="Payments surface, owned by the checkout team."
          />
        </form>
      </Modal>

      <Modal
        open={deleteTarget !== null}
        onClose={closeDelete}
        title="Delete project"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={closeDelete}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleDelete} loading={deleting}>
              Delete project
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          <span className="font-medium text-text">{deleteTarget?.name}</span> and all of its
          records, claims and findings will be permanently deleted. This cannot be undone.
        </p>
      </Modal>
    </div>
  )
}
