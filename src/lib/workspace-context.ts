import { createContext } from 'react'
import type { WorkspaceRow } from '@/types/database'

export interface WorkspaceContextValue {
  workspaces: WorkspaceRow[]
  workspace: WorkspaceRow | null
  activeWorkspaceId: string | null
  loading: boolean
  error: string | null
  switchWorkspace: (id: string) => void
  createWorkspace: (name: string, kind: 'personal' | 'team') => Promise<WorkspaceRow>
  refresh: () => void
}

export const WorkspaceContext = createContext<WorkspaceContextValue | null>(null)
