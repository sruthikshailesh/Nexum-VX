import { RecordChip } from '@/components/nexum/RecordChip'
import { formatDate } from '@/lib/format'
import { staggerStyle } from '@/lib/motion'
import { cn } from '@/lib/utils'
import type { RecordType } from '@/types/database'

export interface TimelineItem {
  refId: string
  type: RecordType
  title: string
  status: string | null
  occurredAt: string | null
}

interface TimelineProps {
  items: TimelineItem[]
  onOpen?: (refId: string) => void
  emptyMessage?: string
  className?: string
}

function sortByDate(items: TimelineItem[]): TimelineItem[] {
  return [...items].sort((a, b) => (b.occurredAt ?? '').localeCompare(a.occurredAt ?? ''))
}

/** Vertical, date-ordered list of records. */
export function Timeline({
  items,
  onOpen,
  emptyMessage = 'No records yet.',
  className,
}: TimelineProps) {
  const ordered = sortByDate(items)

  if (ordered.length === 0) {
    return <p className={cn('text-sm text-muted', className)}>{emptyMessage}</p>
  }

  return (
    <ol className={cn('motion-stagger relative space-y-4 border-l border-border pl-4', className)}>
      {ordered.map((item, index) => (
        <li key={item.refId} className="relative" style={staggerStyle(index)}>
          <span
            aria-hidden
            className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full border border-bg bg-primary"
          />
          <p className="text-xs text-muted">
            {item.occurredAt ? formatDate(item.occurredAt) : 'No date'}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <RecordChip refId={item.refId} onOpen={onOpen} />
            <span className="min-w-0 truncate text-sm text-text">{item.title}</span>
          </div>
          {item.status && <p className="mt-1 text-xs text-muted">{item.status}</p>}
        </li>
      ))}
    </ol>
  )
}
