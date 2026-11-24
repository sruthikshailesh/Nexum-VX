import { Link } from 'react-router-dom'
import { CheckCheck, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { SkeletonLines } from '@/components/ui/Skeleton'
import { groupInbox, type InboxItem } from '@/lib/inbox/derive'
import { cn } from '@/lib/utils'

interface InboxPanelProps {
  items: InboxItem[]
  seen: Set<string>
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  onMark?: (item: InboxItem) => void
  onMarkAll?: () => void
  onNavigate?: () => void
}

/** Presentational inbox body, shared by the bell and the dev gallery. */
export function InboxPanel({
  items,
  seen,
  loading = false,
  error = null,
  onRetry,
  onMark,
  onMarkAll,
  onNavigate,
}: InboxPanelProps) {
  const groups = groupInbox(items)
  const unread = items.filter((item) => !seen.has(item.fingerprint)).length

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-surface shadow-e2">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-text">Inbox</p>
          <p className="text-xs text-muted">
            {unread === 0 ? 'Nothing new' : `${unread} unread ${unread === 1 ? 'item' : 'items'}`}
          </p>
        </div>
        <button
          type="button"
          onClick={onMarkAll}
          disabled={!onMarkAll || items.length === 0 || unread === 0}
          className="inline-flex items-center gap-1 rounded-sm px-2 py-1 text-xs font-medium text-primary transition-colors hover:bg-surface-2 disabled:cursor-not-allowed disabled:text-text-faint"
        >
          <CheckCheck aria-hidden className="h-3.5 w-3.5" />
          Mark all as seen
        </button>
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {unread} unread inbox items
      </p>

      <div className="max-h-[420px] overflow-y-auto px-2 py-2">
        {loading ? (
          <div className="px-2 py-2">
            <SkeletonLines lines={4} />
          </div>
        ) : error ? (
          <div className="space-y-2 px-2 py-2">
            <p className="text-sm text-muted">{error}</p>
            {onRetry && (
              <Button size="sm" variant="secondary" onClick={onRetry}>
                Retry
              </Button>
            )}
          </div>
        ) : items.length === 0 ? (
          <div className="flex items-center gap-2 px-2 py-8 text-sm text-muted">
            <Sparkles aria-hidden className="h-4 w-4 text-primary" />
            You&apos;re all caught up.
          </div>
        ) : (
          groups.map((group) => (
            <section key={group.projectId} className="pb-2" aria-label={group.projectName}>
              <p className="px-2 py-1 text-eyebrow uppercase tracking-wider text-text-faint">
                {group.projectName}
              </p>
              <ul>
                {group.items.map((item) => {
                  const isSeen = seen.has(item.fingerprint)

                  return (
                    <li
                      key={item.key}
                      className="group flex items-start gap-2 rounded-md px-2 py-1.5 hover:bg-surface-2"
                    >
                      <Link
                        to={item.to}
                        onClick={onNavigate}
                        className={cn(
                          'min-w-0 flex-1 text-sm transition-colors hover:text-primary',
                          isSeen ? 'text-text-muted' : 'text-text',
                        )}
                      >
                        {item.sentence}
                      </Link>
                      {isSeen ? (
                        <span className="shrink-0 pt-0.5 text-nano uppercase tracking-wide text-text-faint">
                          Seen
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onMark?.(item)}
                          aria-label={`Mark as seen: ${item.sentence}`}
                          className="shrink-0 rounded-sm px-1.5 py-0.5 text-nano font-medium text-primary opacity-0 transition-opacity focus:opacity-100 group-hover:opacity-100"
                        >
                          Mark as seen
                        </button>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          ))
        )}
      </div>
    </div>
  )
}
