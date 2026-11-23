import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getApiErrorMessage } from '@/lib/api/client'
import { listProjects, type ProjectSummary } from '@/lib/api/projects'
import { useAuth } from '@/hooks/useAuth'
import { useWorkspace } from '@/hooks/useWorkspace'
import { ProjectsContext } from '@/lib/projects-context'

const ACTIVE_PROJECT_KEY = 'nexum.activeProjectId'

interface ProjectsSnapshot {
  /** `${userId}:${workspaceId}` this snapshot belongs to; null until settled. */
  key: string | null
  projects: ProjectSummary[]
  error: string | null
}

const EMPTY_SNAPSHOT: ProjectsSnapshot = { key: null, projects: [], error: null }

function readStoredProjectId(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_PROJECT_KEY)
  } catch {
    return null
  }
}

export function ProjectsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const { workspace, loading: workspaceLoading } = useWorkspace()
  const userId = user?.id ?? null
  const workspaceId = workspace?.id ?? null
  const snapshotKey = userId && workspaceId ? `${userId}:${workspaceId}` : null

  const [snapshot, setSnapshot] = useState<ProjectsSnapshot>(EMPTY_SNAPSHOT)
  const [reloadToken, setReloadToken] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(readStoredProjectId)

  useEffect(() => {
    if (!workspaceId || !snapshotKey) {
      return
    }

    let active = true

    void (async () => {
      try {
        const projects = await listProjects(workspaceId)

        if (active) {
          setSnapshot({ key: snapshotKey, projects, error: null })
        }
      } catch (error) {
        if (active) {
          setSnapshot({ key: snapshotKey, projects: [], error: getApiErrorMessage(error) })
        }
      }
    })()

    return () => {
      active = false
    }
  }, [workspaceId, snapshotKey, reloadToken])

  // Keep the current list while refetching so renames do not blank the switcher
  // and breadcrumb for a moment.
  const refresh = useCallback(() => {
    setSnapshot((current) => ({ ...current, error: null }))
    setReloadToken((token) => token + 1)
  }, [])

  // Stable identity: effects that sync the URL project into the switcher depend on it.
  const setActiveProjectId = useCallback((projectId: string) => setSelectedId(projectId), [])

  const patchProject = useCallback(
    (patch: { id: string; name?: string; description?: string | null }) => {
      setSnapshot((current) => ({
        ...current,
        projects: current.projects.map((project) =>
          project.id === patch.id
            ? {
                ...project,
                ...(patch.name !== undefined ? { name: patch.name } : {}),
                ...(patch.description !== undefined ? { description: patch.description } : {}),
              }
            : project,
        ),
      }))
    },
    [],
  )

  const projects = useMemo(
    () => (snapshotKey && snapshot.key === snapshotKey ? snapshot.projects : []),
    [snapshotKey, snapshot.key, snapshot.projects],
  )

  // Fall back to the first project when the stored one is gone or unknown.
  const activeProject = projects.find((project) => project.id === selectedId) ?? projects[0] ?? null
  const activeProjectId = activeProject?.id ?? null

  useEffect(() => {
    try {
      if (activeProjectId) {
        window.localStorage.setItem(ACTIVE_PROJECT_KEY, activeProjectId)
      } else {
        window.localStorage.removeItem(ACTIVE_PROJECT_KEY)
      }
    } catch {
      // Storage may be unavailable (private mode); the selection still works in memory.
    }
  }, [activeProjectId])

  const value = useMemo(
    () => ({
      projects,
      activeProject,
      activeProjectId,
      setActiveProjectId,
      patchProject,
      loading: workspaceLoading || (Boolean(snapshotKey) && snapshot.key !== snapshotKey),
      error: snapshotKey && snapshot.key === snapshotKey ? snapshot.error : null,
      refresh,
    }),
    [
      projects,
      activeProject,
      activeProjectId,
      workspaceLoading,
      snapshotKey,
      snapshot.key,
      snapshot.error,
      refresh,
      patchProject,
      setActiveProjectId,
    ],
  )

  return <ProjectsContext.Provider value={value}>{children}</ProjectsContext.Provider>
}
