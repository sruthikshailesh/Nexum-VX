import { createContext } from 'react'

export interface RecordPreviewContextValue {
  openRecord: (refId: string, projectId?: string) => void
  closeRecord: () => void
}

export const RecordPreviewContext = createContext<RecordPreviewContextValue | null>(null)
