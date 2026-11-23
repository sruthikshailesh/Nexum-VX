import { useCallback, useState } from 'react'
import { flagDuplicateRefs, MAX_FILES_PER_BATCH, parseFile, type ParseResult } from '@/lib/ingest'

export type UploadStatus = 'ready' | 'warning' | 'error' | 'importing' | 'imported'

export interface UploadQueueItem {
  id: string
  fileName: string
  mime: string
  size: number
  /** Cached file contents, read once for parsing and preview. */
  text: string
  parse: ParseResult
  status: UploadStatus
  error: string | null
  result: { created: number; updated: number } | null
}

export interface AddFilesResult {
  added: UploadQueueItem[]
  /** Files ignored because the batch was already at 20. */
  overflow: number
}

function statusFor(parse: ParseResult): UploadStatus {
  // A file with no records left has failed outright. Row-level errors on a file
  // that still has records are warning-level: the other rows still import.
  if (parse.records.length === 0) {
    return 'error'
  }

  return parse.errors.length > 0 || parse.warnings.length > 0 ? 'warning' : 'ready'
}

export function useUploadQueue() {
  const [items, setItems] = useState<UploadQueueItem[]>([])
  const [adding, setAdding] = useState(false)

  const addFiles = useCallback(
    async (files: File[]): Promise<AddFilesResult> => {
      const room = Math.max(0, MAX_FILES_PER_BATCH - items.length)
      const accepted = files.slice(0, room)
      const overflow = files.length - accepted.length

      if (accepted.length === 0) {
        return { added: [], overflow }
      }

      setAdding(true)

      try {
        const added = await Promise.all(
          accepted.map(async (file): Promise<UploadQueueItem> => {
            // Read once; the cached text serves both parsing and the preview.
            const text = await file.text().catch(() => null)
            const parse = await parseFile(file, text ?? undefined)

            return {
              id: crypto.randomUUID(),
              fileName: file.name,
              mime: file.type || '',
              size: file.size,
              text: text ?? '',
              parse,
              status: statusFor(parse),
              error: parse.errors[0] ?? null,
              result: null,
            }
          }),
        )

        // Ref IDs repeated across the batch: the later file wins on import.
        flagDuplicateRefs(added.map((item) => ({ fileName: item.fileName, parse: item.parse })))

        setItems((current) => [...current, ...added])

        return { added, overflow }
      } finally {
        setAdding(false)
      }
    },
    [items.length],
  )

  const removeItem = useCallback((id: string) => {
    setItems((current) => current.filter((item) => item.id !== id))
  }, [])

  const clear = useCallback(() => {
    setItems([])
  }, [])

  const updateItem = useCallback((id: string, patch: Partial<UploadQueueItem>) => {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)))
  }, [])

  return { items, adding, addFiles, removeItem, clear, updateItem }
}
