import { useMemo } from 'react'
import { buildHeatmap } from '@/lib/overview/heatmap'
import type { DecisionCounts } from '@/lib/api/decisions'
import type { OverviewFinding, OverviewRecord } from '@/lib/overview/types'
import { cn } from '@/lib/utils'

const INTENSITY_CLASSES = [
  'bg-surface-2',
  'bg-primary/25',
  'bg-primary/45',
  'bg-primary/70',
  'bg-primary',
]

function intensity(count: number, max: number): number {
  if (count <= 0) return 0
  if (max <= 1) return 4
  return Math.min(4, Math.max(1, Math.ceil((count / max) * 4)))
}

interface ActivityHeatmapProps {
  records: OverviewRecord[]
  findings?: OverviewFinding[]
  decisions?: DecisionCounts | null
  className?: string
}

/**
 * Twelve weeks of project activity. Records are bucketed by occurred_at; when
 * available, review timestamps and the last decision detection are added too.
 */
export function ActivityHeatmap({
  records,
  findings = [],
  decisions = null,
  className,
}: ActivityHeatmapProps) {
  const heatmap = useMemo(() => {
    const dates: Array<string | null> = records.map((record) => record.occurredAt)

    for (const finding of findings) {
      if (finding.reviewStatus !== 'pending') {
        dates.push(finding.updatedAt)
      }
    }

    if (decisions?.lastDetectedAt) {
      dates.push(decisions.lastDetectedAt)
    }

    return buildHeatmap(dates)
  }, [records, findings, decisions])

  const max = Math.max(...heatmap.weeks.map((week) => week.count), 0)

  if (heatmap.total === 0 && heatmap.undated === 0) {
    return (
      <p className={cn('py-4 text-sm text-muted', className)}>
        No dated records yet. Add records with dates to see activity.
      </p>
    )
  }

  return (
    <div className={cn('space-y-3', className)}>
      <div
        role="img"
        aria-label={`Project activity over the last 12 weeks: ${heatmap.total} dated events${
          heatmap.undated > 0 ? `, ${heatmap.undated} without a date` : ''
        }.`}
        className="flex items-end gap-1"
      >
        {heatmap.weeks.map((week) => (
          <span
            key={week.start}
            title={`Week of ${week.start}: ${week.count} ${week.count === 1 ? 'event' : 'events'}`}
            aria-hidden
            className={cn(
              'h-10 min-w-0 flex-1 rounded-sm border border-border/60 transition-colors duration-120',
              INTENSITY_CLASSES[intensity(week.count, max)],
            )}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>
          {heatmap.total} dated {heatmap.total === 1 ? 'event' : 'events'} in 12 weeks
          {heatmap.undated > 0 && ` · ${heatmap.undated} without a date`}
        </span>
        <span className="flex items-center gap-1.5">
          Less
          {INTENSITY_CLASSES.map((className, index) => (
            <span
              key={index}
              aria-hidden
              className={cn('h-2.5 w-2.5 rounded-sm border border-border/60', className)}
            />
          ))}
          More
        </span>
      </div>
    </div>
  )
}
