import { useCallback, useEffect, useState } from 'react'
import { checkDatabaseSchema } from '@/lib/api/health'
import { checkSupabaseReachable } from '@/lib/supabase'

export type HealthStatus = 'checking' | 'reachable' | 'unreachable'

export function useSupabaseHealth() {
  const [status, setStatus] = useState<HealthStatus>('checking')
  const [schemaStatus, setSchemaStatus] = useState<HealthStatus>('checking')
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let active = true

    void Promise.all([checkSupabaseReachable(), checkDatabaseSchema()]).then(
      ([reachable, schemaReachable]) => {
        if (active) {
          setStatus(reachable ? 'reachable' : 'unreachable')
          setSchemaStatus(schemaReachable ? 'reachable' : 'unreachable')
        }
      },
    )

    return () => {
      active = false
    }
  }, [refreshKey])

  const refresh = useCallback(() => {
    setStatus('checking')
    setSchemaStatus('checking')
    setRefreshKey((value) => value + 1)
  }, [])

  return { status, schemaStatus, refresh }
}
