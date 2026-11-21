import { useCallback, useState } from 'react'
import { useProjects } from '@/hooks/useProjects'
import { useToast } from '@/hooks/useToast'
import { useWorkspace } from '@/hooks/useWorkspace'
import { getApiErrorMessage } from '@/lib/api/client'
import { loadDemo } from '@/lib/api/demo'

export function useLoadDemo() {
  const { workspace } = useWorkspace()
  const { refresh, setActiveProjectId } = useProjects()
  const { toast } = useToast()
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    if (!workspace) {
      toast({
        title: 'Workspace not ready',
        description: 'Wait a moment for your workspace to load, then try again.',
        variant: 'error',
      })
      return
    }

    setLoading(true)

    try {
      const result = await loadDemo(workspace.id)
      const total = result.created + result.updated

      setActiveProjectId(result.projectId)
      refresh()
      toast({
        title: 'ShopSphere demo loaded',
        description: `${total} records loaded`,
      })
    } catch (error) {
      toast({
        title: 'Could not load the demo project',
        description: getApiErrorMessage(error),
        variant: 'error',
      })
    } finally {
      setLoading(false)
    }
  }, [workspace, refresh, setActiveProjectId, toast])

  return { load, loading }
}
