import { useContext } from 'react'
import { ProjectsContext, type ProjectsContextValue } from '@/lib/projects-context'

export function useProjects(): ProjectsContextValue {
  const value = useContext(ProjectsContext)

  if (!value) {
    throw new Error('useProjects must be used inside a ProjectsProvider.')
  }

  return value
}
