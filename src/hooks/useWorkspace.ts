import { useContext } from 'react'
import { WorkspaceContext, type WorkspaceContextValue } from '@/lib/workspace-context'

export function useWorkspace(): WorkspaceContextValue {
  const value = useContext(WorkspaceContext)

  if (!value) {
    throw new Error('useWorkspace must be used inside a WorkspaceProvider.')
  }

  return value
}
