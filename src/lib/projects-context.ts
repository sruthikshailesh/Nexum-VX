import { createContext } from 'react'
import type { ProjectSummary } from '@/lib/api/projects'

export interface ProjectsContextValue {
  projects: ProjectSummary[]
  activeProject: ProjectSummary | null
  activeProjectId: string | null
  setActiveProjectId: (projectId: string) => void
  /** Applies an edited name or description without waiting for a refetch. */
  patchProject: (patch: { id: string; name?: string; description?: string | null }) => void
  loading: boolean
  error: string | null
  refresh: () => void
}

export const ProjectsContext = createContext<ProjectsContextValue | null>(null)
