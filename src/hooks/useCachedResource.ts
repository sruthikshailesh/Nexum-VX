import { useCallback, useEffect, useState } from 'react'
import { dropCache, readCache, writeCache } from '@/lib/api/cache'
import { getApiErrorMessage } from '@/lib/api/client'
import { useToast } from '@/hooks/useToast'

interface Failure {
  key: string
  message: string
}

export interface CachedResource<T> {
  data: T | null
  loading: boolean
  error: string | null
  refresh: () => void
}

/**
 * Reads project data from the shared cache first, so switching tabs or paging
 * back to a visited page does not refetch identical data.
 *
 * `load` must be stable (wrap it in useCallback); the key must encode every
 * input the query depends on.
 */
export function useCachedResource<T>(
  key: string | null,
  load: () => Promise<T>,
  label: string,
): CachedResource<T> {
  const { toast } = useToast()
  const [snapshot, setSnapshot] = useState<{ key: string; data: T } | null>(null)
  const [failure, setFailure] = useState<Failure | null>(null)
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    if (!key) {
      return
    }

    // Already cached: render it without a request.
    if (readCache<T>(key) !== undefined) {
      return
    }

    let active = true

    void (async () => {
      try {
        const value = await load()

        if (!active) {
          return
        }

        writeCache(key, value)
        setSnapshot({ key, data: value })
      } catch (error) {
        console.error(`[${label}]`, error)

        if (!active) {
          return
        }

        const message = getApiErrorMessage(error)
        setFailure({ key, message })
        toast({ title: `${label} could not be loaded`, description: message, variant: 'error' })
      }
    })()

    return () => {
      active = false
    }
  }, [key, reloadToken, load, label, toast])

  const cached = key ? readCache<T>(key) : undefined
  const data = key ? (snapshot?.key === key ? snapshot.data : (cached ?? null)) : null
  const error = key && failure?.key === key ? failure.message : null
  const loading = Boolean(key) && data === null && error === null

  const refresh = useCallback(() => {
    if (key) {
      dropCache(key)
    }

    setFailure(null)
    setReloadToken((token) => token + 1)
  }, [key])

  return { data, loading, error, refresh }
}
