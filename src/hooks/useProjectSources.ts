import { useCallback, useEffect, useState } from 'react'
import { getApiErrorMessage } from '@/lib/api/client'
import { listSources } from '@/lib/api/sources'
import type { SourceRow } from '@/types/database'

interface SourceSnapshot {
  projectId: string
  sources: SourceRow[]
}

interface SourceFailure {
  projectId: string
  message: string
}

export function useProjectSources(projectId: string | null) {
  const [snapshot, setSnapshot] = useState<SourceSnapshot | null>(null)
  const [failure, setFailure] = useState<SourceFailure | null>(null)
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    if (!projectId) {
      return
    }

    let active = true

    void (async () => {
      try {
        const sources = await listSources(projectId)

        if (active) {
          setSnapshot({ projectId, sources })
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

  const sources = projectId && snapshot?.projectId === projectId ? snapshot.sources : []
  const error = projectId && failure?.projectId === projectId ? failure.message : null
  const loading = Boolean(projectId) && snapshot?.projectId !== projectId && error === null

  // Keep the current list visible while refetching so imports do not blank the
  // Sources section.
  const refresh = useCallback(() => {
    setFailure(null)
    setReloadToken((token) => token + 1)
  }, [])

  return { sources, loading, error, refresh }
}
