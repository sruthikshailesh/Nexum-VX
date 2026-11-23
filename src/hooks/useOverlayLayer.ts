import { useCallback, useEffect, useRef } from 'react'
import { isTopOverlay, popOverlay, pushOverlay } from '@/lib/overlayStack'

/**
 * Registers a popover/menu/dialog in the global overlay stack while `open`, so
 * Escape closes only the topmost overlay.
 *
 * Returns a stable predicate: true while this overlay is the topmost one.
 */
export function useOverlayLayer(open: boolean): () => boolean {
  const idRef = useRef<string | null>(null)

  useEffect(() => {
    if (!open) return
    const id = pushOverlay()
    idRef.current = id
    return () => {
      popOverlay(id)
      idRef.current = null
    }
  }, [open])

  return useCallback(() => {
    const id = idRef.current
    return id === null ? false : isTopOverlay(id)
  }, [])
}
