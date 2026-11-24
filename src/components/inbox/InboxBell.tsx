import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Bell } from 'lucide-react'
import { InboxPanel } from '@/components/inbox/InboxPanel'
import { useAuth } from '@/hooks/useAuth'
import { useOverlayLayer } from '@/hooks/useOverlayLayer'
import { useProjects } from '@/hooks/useProjects'
import { useWorkspaceFacts } from '@/hooks/useWorkspaceFacts'
import { deriveInbox, type InboxItem } from '@/lib/inbox/derive'
import {
  markAllSeen,
  markSeen,
  pruneSeen,
  readSeen,
  unseenItems,
} from '@/lib/inbox/seen'

/**
 * Inbox bell: unseen count badge plus a grouped panel. Seen fingerprints live
 * in localStorage per user; an item reappears when its count or hash changes.
 */
export function InboxBell() {
  const { user } = useAuth()
  const { projects } = useProjects()
  const factsResource = useWorkspaceFacts(projects)
  const [open, setOpen] = useState(false)
  const userId = user?.id ?? null
  const [seenSnapshot, setSeenSnapshot] = useState<{ userId: string | null; seen: Set<string> }>(
    () => ({ userId, seen: readSeen(window.localStorage, userId) }),
  )
  const panelRef = useRef<HTMLDivElement>(null)
  const isTopOverlay = useOverlayLayer(open)

  // A different signed-in user starts from their own stored seen set.
  const seen =
    seenSnapshot.userId === userId
      ? seenSnapshot.seen
      : readSeen(window.localStorage, userId)

  const setSeen = useCallback(
    (next: Set<string>) => setSeenSnapshot({ userId, seen: next }),
    [userId],
  )

  const items: InboxItem[] = useMemo(
    () => (factsResource.data ? deriveInbox(factsResource.data) : []),
    [factsResource.data],
  )
  const unseen = unseenItems(items, seen)

  const close = useCallback(() => setOpen(false), [])

  const openPanel = useCallback(() => {
    setSeen(pruneSeen(window.localStorage, userId, items))
    factsResource.refresh()
    setOpen(true)
  }, [factsResource, items, setSeen, userId])

  // Focus the panel and trap Tab inside it while open.
  useEffect(() => {
    if (!open) return

    const panel = panelRef.current
    const focusable = panel?.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )
    focusable?.[0]?.focus()

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isTopOverlay()) {
        event.preventDefault()
        setOpen(false)
        return
      }

      if (event.key !== 'Tab' || !focusable || focusable.length === 0) return

      const first = focusable[0]
      const last = focusable[focusable.length - 1]

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, isTopOverlay])

  const handleMarkAll = () => {
    setSeen(markAllSeen(window.localStorage, userId, items))
  }

  const handleMark = (item: InboxItem) => {
    setSeen(markSeen(window.localStorage, userId, [item.fingerprint]))
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => (open ? close() : openPanel())}
        aria-label={
          unseen.length > 0 ? `Inbox, ${unseen.length} unread items` : 'Inbox, no unread items'
        }
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls="inbox-panel"
        className="relative rounded-sm p-2 text-text-muted transition-colors duration-120 hover:bg-surface-2 hover:text-text"
      >
        <Bell className="h-5 w-5" />
        {unseen.length > 0 && (
          <span
            aria-hidden
            className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-gold px-1 text-nano font-semibold text-bg"
          >
            {unseen.length > 9 ? '9+' : unseen.length}
          </span>
        )}
      </button>

      {open && (
        <>
          <button
            type="button"
            aria-label="Close inbox"
            onClick={close}
            className="fixed inset-0 z-dropdown cursor-default bg-transparent"
          />
          <div
            id="inbox-panel"
            ref={panelRef}
            role="dialog"
            aria-label="Inbox"
            className="absolute right-0 top-full z-dropdown mt-2 w-[360px] max-w-[calc(100vw-2rem)] animate-fade-up"
          >
            <InboxPanel
              items={items}
              seen={seen}
              loading={factsResource.loading}
              error={factsResource.error}
              onRetry={factsResource.refresh}
              onMark={handleMark}
              onMarkAll={handleMarkAll}
              onNavigate={close}
            />
          </div>
        </>
      )}
    </div>
  )
}
