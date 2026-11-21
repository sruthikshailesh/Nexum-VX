import { useCallback, useEffect, useState } from 'react'
import { getApiErrorMessage } from '@/lib/api/client'
import { getProjectOverview, type ProjectOverview } from '@/lib/api/overview'

interface OverviewSnapshot {
  projectId: string
  overview: ProjectOverview
}

interface OverviewFailure {
  projectId: string
  message: string
}

export function useProjectOverview(projectId: string | null) {
  const [snapshot, setSnapshot] = useState<OverviewSnapshot | null>(null)
  const [failure, setFailure] = useState<OverviewFailure | null>(null)
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    if (!projectId) {
      return
    }

    let active = true

    void (async () => {
      try {
        const overview = await getProjectOverview(projectId)

        if (active) {
          setSnapshot({ projectId, overview })
        }
      } catch (error) {
        if (active) {
          setFailure({ projectId, message: getApiErrorMessage(error) })
        }
      }
    })()

    return () => {
      active = false
    }
  }, [projectId, reloadToken])

  const overview = projectId && snapshot?.projectId === projectId ? snapshot.overview : null
  const error = projectId && failure?.projectId === projectId ? failure.message : null
  const loading = Boolean(projectId) && overview === null && error === null

  // Keep the current overview visible while refetching so uploads do not unmount
  // the Records tab mid-import.
  const refresh = useCallback(() => {
    setFailure(null)
    setReloadToken((token) => token + 1)
  }, [])

  return { overview, loading, error, refresh }
}
