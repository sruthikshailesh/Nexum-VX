import { useContext } from 'react'
import { RecordPreviewContext, type RecordPreviewContextValue } from '@/lib/record-preview-context'

export function useRecordPreview(): RecordPreviewContextValue {
  const value = useContext(RecordPreviewContext)

  if (!value) {
    throw new Error('useRecordPreview must be used inside a RecordPreviewProvider.')
  }

  return value
}
