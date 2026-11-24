import { useCallback, useMemo } from 'react'
import { cacheKeys } from '@/lib/api/cache'
import type { ProjectSummary } from '@/lib/api/projects'
import { loadWorkspaceOverview, OVERVIEW_PROJECT_CAP } from '@/lib/api/workspaceOverview'
import { useCachedResource } from '@/hooks/useCachedResource'
import type { ProjectFacts } from '@/lib/overview/types'

/**
 * Facts for the Overview command center and the Inbox bell, capped to the ten
 * most recent projects and cached until a project mutation invalidates them.
 */
export function useWorkspaceFacts(projects: ProjectSummary[]) {
  const selected = useMemo(
    () => projects.slice(0, OVERVIEW_PROJECT_CAP),
    [projects],
  )

  const key =
    selected.length > 0
      ? cacheKeys.workspaceOverview(selected.map((project) => project.id))
      : null

  const load = useCallback(() => loadWorkspaceOverview(selected), [selected])

  return useCachedResource<ProjectFacts[]>(key, load, 'Workspace overview')
}
