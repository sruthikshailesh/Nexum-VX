import { useEffect } from 'react'
import { acquireScrollLock } from '@/lib/scrollLock'

/**
 * Holds one reference-counted scroll lock while `open` is true. The lock is
 * always released on unmount (including error unmounts) so no stale
 * `overflow: hidden` can survive a closed overlay or a route change.
 */
export function useScrollLock(open: boolean, label = 'overlay'): void {
  useEffect(() => {
    if (!open) return
    const lease = acquireScrollLock(label)
    return () => lease.release()
  }, [open, label])
}
