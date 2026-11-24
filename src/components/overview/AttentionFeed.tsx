import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  FileWarning,
  RefreshCw,
  Scale,
  SearchCheck,
  Sparkles,
} from 'lucide-react'
import type { InboxItem, InboxItemKind } from '@/lib/inbox/derive'
import { Button } from '@/components/ui/Button'
import { SkeletonLines } from '@/components/ui/Skeleton'
import { cn } from '@/lib/utils'

const KIND_ICON: Record<InboxItemKind, typeof AlertCircle> = {
  failed_run: AlertCircle,
  pending_review: SearchCheck,
  stale_analysis: RefreshCw,
  needs_rereview: RefreshCw,
  stale_output: FileWarning,
  decision_candidates: Scale,
  open_decisions: Scale,
}

interface AttentionFeedProps {
  items: InboxItem[]
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  /** Hide the project label when the feed is already project-scoped. */
  hideProject?: boolean
  limit?: number
  emptyText?: string
  className?: string
}

/**
 * "Needs your attention": the same derivation the Inbox bell uses, rendered as
 * a compact list of sentences.
 */
export function AttentionFeed({
  items,
  loading = false,
  error = null,
  onRetry,
  hideProject = false,
  limit = 6,
  emptyText = "You're all caught up.",
  className,
}: AttentionFeedProps) {
  const visible = useMemo(() => items.slice(0, Math.max(0, limit)), [items, limit])

  if (loading) {
    return (
      <div className={cn('py-2', className)}>
        <SkeletonLines lines={3} />
      </div>
    )
  }

  if (error) {
    return (
      <div className={cn('space-y-2 py-2', className)}>
        <p className="text-sm text-muted">{error}</p>
        {onRetry && (
          <Button size="sm" variant="secondary" onClick={onRetry}>
            Retry
          </Button>
        )}
      </div>
    )
  }

  if (visible.length === 0) {
    return (
      <div className={cn('flex items-center gap-3 py-6 text-sm text-muted', className)}>
        <Sparkles aria-hidden className="h-4 w-4 text-primary" />
        <span>{emptyText}</span>
      </div>
    )
  }

  return (
    <ul className={cn('divide-y divide-border', className)}>
      {visible.map((item) => {
        const Icon = KIND_ICON[item.kind]

        return (
          <li key={item.key}>
            <Link
              to={item.to}
              className="group flex items-start gap-3 py-3 transition-colors duration-120 hover:text-primary"
            >
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-surface-2 text-text-muted">
                <Icon aria-hidden className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm text-text group-hover:text-primary">
                  {item.sentence}
                </span>
                {!hideProject && (
                  <span className="mt-0.5 block text-xs text-muted">{item.projectName}</span>
                )}
              </span>
              <ArrowRight
                aria-hidden
                className="mt-1 h-3.5 w-3.5 shrink-0 text-text-faint transition-transform duration-120 group-hover:translate-x-0.5 group-hover:text-primary"
              />
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
