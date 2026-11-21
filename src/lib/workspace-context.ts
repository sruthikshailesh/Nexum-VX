import { createContext } from 'react'
import type { WorkspaceRow } from '@/types/database'

export interface WorkspaceContextValue {
  workspace: WorkspaceRow | null
  loading: boolean
  error: string | null
  refresh: () => void
}

export const WorkspaceContext = createContext<WorkspaceContextValue | null>(null)
