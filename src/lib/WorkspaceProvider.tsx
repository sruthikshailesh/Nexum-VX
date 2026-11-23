import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getApiErrorMessage } from '@/lib/api/client'
import {
  createWorkspace as createWorkspaceApi,
  ensureWorkspace,
  listWorkspaces,
} from '@/lib/api/workspaces'
import { useAuth } from '@/hooks/useAuth'
import type { WorkspaceRow } from '@/types/database'
import { WorkspaceContext } from '@/lib/workspace-context'

const ACTIVE_WORKSPACE_KEY = 'nexum.activeWorkspaceId'

function readStoredWorkspaceId(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_WORKSPACE_KEY)
  } catch {
    return null
  }
}

interface WorkspaceSnapshot {
  key: string | null
  workspaces: WorkspaceRow[]
  error: string | null
}

const EMPTY_SNAPSHOT: WorkspaceSnapshot = { key: null, workspaces: [], error: null }

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot>(EMPTY_SNAPSHOT)
  const [reloadToken, setReloadToken] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(readStoredWorkspaceId)

  useEffect(() => {
    if (!userId) {
      return
    }

    let active = true

    void (async () => {
      try {
        // Ensure at least one workspace exists.
        await ensureWorkspace()
        const workspaces = await listWorkspaces()

        if (active) {
          setSnapshot({ key: userId, workspaces, error: null })
        }
      } catch (error) {
        if (active) {
          setSnapshot({ key: userId, workspaces: [], error: getApiErrorMessage(error) })
        }
      }
    })()

    return () => {
      active = false
    }
  }, [userId, reloadToken])

  const workspaces = useMemo(
    () => (userId && snapshot.key === userId ? snapshot.workspaces : []),
    [userId, snapshot.key, snapshot.workspaces],
  )

  // Resolve active workspace: stored selection if present, else first.
  const activeWorkspace =
    workspaces.find((w) => w.id === selectedId) ?? workspaces[0] ?? null
  const activeWorkspaceId = activeWorkspace?.id ?? null

  useEffect(() => {
    try {
      if (activeWorkspaceId) {
        window.localStorage.setItem(ACTIVE_WORKSPACE_KEY, activeWorkspaceId)
      } else {
        window.localStorage.removeItem(ACTIVE_WORKSPACE_KEY)
      }
    } catch {
      // ignore
    }
  }, [activeWorkspaceId])

  const switchWorkspace = useCallback((id: string) => {
    setSelectedId(id)
    // Clear active project so it resets to the new workspace's most recent.
    try {
      window.localStorage.removeItem('nexum.activeProjectId')
    } catch {
      // ignore
    }
  }, [])

  const createWorkspace = useCallback(
    async (name: string, kind: 'personal' | 'team') => {
      const created = await createWorkspaceApi({ name, kind })
      setSnapshot((current) => ({
        ...current,
        workspaces: [...current.workspaces, created],
      }))
      setSelectedId(created.id)
      try {
        window.localStorage.removeItem('nexum.activeProjectId')
      } catch {
        // ignore
      }
      return created
    },
    [],
  )

  const refresh = useCallback(() => {
    setSnapshot((current) => ({ ...current, key: null, error: null }))
    setReloadToken((token) => token + 1)
  }, [])

  const value = useMemo(
    () => ({
      workspaces,
      workspace: activeWorkspace,
      activeWorkspaceId,
      loading: Boolean(userId) && snapshot.key !== userId,
      error: userId ? snapshot.error : null,
      switchWorkspace,
      createWorkspace,
      refresh,
    }),
    [workspaces, activeWorkspace, activeWorkspaceId, userId, snapshot.key, snapshot.error, switchWorkspace, createWorkspace, refresh],
  )

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
}
