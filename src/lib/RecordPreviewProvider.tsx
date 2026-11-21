import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { RecordDrawerContainer } from '@/components/nexum/RecordDrawerContainer'
import { useProjects } from '@/hooks/useProjects'
import { normaliseRef } from '@/lib/refs'
import { RecordPreviewContext } from '@/lib/record-preview-context'

interface PreviewTarget {
  refId: string
  projectId: string | null
}

interface RecordPreviewProviderProps {
  children: ReactNode
}

/**
 * Holds "which record is open" for the whole shell so any RecordChip or
 * LinkedText call site can open the drawer without local state.
 */
export function RecordPreviewProvider({ children }: RecordPreviewProviderProps) {
  const { activeProject } = useProjects()
  const activeProjectId = activeProject?.id ?? null
  const [target, setTarget] = useState<PreviewTarget | null>(null)

  const openRecord = useCallback(
    (refId: string, projectId?: string) => {
      setTarget({ refId: normaliseRef(refId), projectId: projectId ?? activeProjectId })
    },
    [activeProjectId],
  )

  const closeRecord = useCallback(() => {
    setTarget(null)
  }, [])

  const value = useMemo(() => ({ openRecord, closeRecord }), [openRecord, closeRecord])

  return (
    <RecordPreviewContext.Provider value={value}>
      {children}
      <RecordDrawerContainer
        projectId={target?.projectId ?? null}
        refId={target?.refId ?? null}
        onClose={closeRecord}
      />
    </RecordPreviewContext.Provider>
  )
}
