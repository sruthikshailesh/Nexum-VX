import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getApiErrorMessage } from '@/lib/api/client'
import { ensureWorkspace } from '@/lib/api/workspaces'
import { useAuth } from '@/hooks/useAuth'
import type { WorkspaceRow } from '@/types/database'
import { WorkspaceContext } from '@/lib/workspace-context'

interface WorkspaceSnapshot {
  /** User id this snapshot belongs to; null until the first load settles. */
  key: string | null
  workspace: WorkspaceRow | null
  error: string | null
}

const EMPTY_SNAPSHOT: WorkspaceSnapshot = { key: null, workspace: null, error: null }

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot>(EMPTY_SNAPSHOT)
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    if (!userId) {
      return
    }

    let active = true

    void (async () => {
      try {
        const workspace = await ensureWorkspace()

        if (active) {
          setSnapshot({ key: userId, workspace, error: null })
        }
      } catch (error) {
        if (active) {
          setSnapshot({ key: userId, workspace: null, error: getApiErrorMessage(error) })
        }
      }
    })()

    return () => {
      active = false
    }
  }, [userId, reloadToken])

  const refresh = useCallback(() => {
    setSnapshot((current) => ({ ...current, key: null, error: null }))
    setReloadToken((token) => token + 1)
  }, [])

  const value = useMemo(
    () => ({
      workspace: userId ? snapshot.workspace : null,
      loading: Boolean(userId) && snapshot.key !== userId,
      error: userId ? snapshot.error : null,
      refresh,
    }),
    [userId, snapshot, refresh],
  )

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
}
