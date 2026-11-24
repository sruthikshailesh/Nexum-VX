import { useEffect, useState } from 'react'
import { RecordDrawer } from '@/components/nexum/RecordDrawer'
import { useRecordPreview } from '@/hooks/useRecordPreview'
import { getApiErrorMessage } from '@/lib/api/client'
import { getRecordByRef } from '@/lib/api/records'
import { normaliseRef } from '@/lib/refs'
import type { RecordDetail } from '@/types/records'

interface Snapshot {
  key: string
  record: RecordDetail | null
  error: string | null
}

interface RecordDrawerContainerProps {
  projectId: string | null
  refId: string | null
  onClose: () => void
}

/** Thin data container: fetches the record selected by ref ID for the drawer. */
export function RecordDrawerContainer({ projectId, refId, onClose }: RecordDrawerContainerProps) {
  const { openRecord } = useRecordPreview()
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const key = projectId && refId ? `${projectId}:${normaliseRef(refId)}` : null

  useEffect(() => {
    if (!projectId || !refId) {
      return
    }

    const requestedKey = `${projectId}:${normaliseRef(refId)}`
    let active = true

    void (async () => {
      try {
        const record = await getRecordByRef(projectId, refId)

        if (active) {
          setSnapshot({ key: requestedKey, record, error: null })
        }
      } catch (error) {
        if (active) {
          setSnapshot({ key: requestedKey, record: null, error: getApiErrorMessage(error) })
        }
      }
    })()

    return () => {
      active = false
    }
  }, [projectId, refId])

  const current = key && snapshot?.key === key ? snapshot : null

  return (
    <RecordDrawer
      open={key !== null}
      record={current?.record ?? null}
      loading={key !== null && current === null}
      error={current?.error ?? null}
      projectId={projectId}
      onClose={onClose}
      onOpenRef={(nextRef) => {
        if (projectId) {
          openRecord(nextRef, projectId)
        }
      }}
    />
  )
}
