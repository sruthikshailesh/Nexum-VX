import { useMemo, useState } from 'react'
import {
  buildActivityHeatmap,
  monthLabel,
  type HeatUnit,
} from '@/lib/overview/heatmap'
import {
  readHeatmapWindow,
  writeHeatmapWindow,
  type HeatmapWindow,
} from '@/lib/overview/heatmapPrefs'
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
 * Project activity. Recent 12 weeks when they have data; otherwise the
 * project's full range by month. Records are bucketed by occurred_at; when
 * available, review timestamps and the last decision detection are added too.
 */
export function ActivityHeatmap({
  records,
  findings = [],
  decisions = null,
  className,
}: ActivityHeatmapProps) {
  const [preference, setPreference] = useState<HeatmapWindow | null>(() =>
    readHeatmapWindow(window.localStorage),
  )

  const activity = useMemo(() => {
    const dates: Array<string | null> = records.map((record) => record.occurredAt)

    for (const finding of findings) {
      if (finding.reviewStatus !== 'pending') {
        dates.push(finding.updatedAt)
      }
    }

    if (decisions?.lastDetectedAt) {
      dates.push(decisions.lastDetectedAt)
    }

    return buildActivityHeatmap(dates)
  }, [records, findings, decisions])

  const unit: HeatUnit =
    preference === 'recent' ? 'week' : preference === 'full' ? 'month' : activity.unit

  const cells = useMemo(() => {
    if (unit === 'week') {
      return activity.weekly.weeks.map((week) => ({
        key: week.start,
        count: week.count,
        label: `Week of ${week.start}`,
      }))
    }

    return activity.monthly.months.map((month) => ({
      key: month.start,
      count: month.count,
      label: monthLabel(month.start),
    }))
  }, [activity, unit])

  const max = Math.max(...cells.map((cell) => cell.count), 0)
  const total = cells.reduce((sum, cell) => sum + cell.count, 0)
  const hasDated = activity.weekly.total > 0 || activity.monthly.total > 0

  if (!hasDated) {
    return (
      <p className={cn('py-4 text-sm text-muted', className)}>
        No dated records yet. Add records with dates to see activity.
        {activity.undated > 0 &&
          ` ${activity.undated} ${activity.undated === 1 ? 'record has' : 'records have'} no date.`}
      </p>
    )
  }

  const choose = (next: HeatmapWindow) => {
    setPreference(next)
    writeHeatmapWindow(window.localStorage, next)
  }

  return (
    <div className={cn('space-y-3', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Activity range"
          className="flex rounded-md border border-border bg-surface-2/40 p-0.5"
        >
          {(
            [
              { value: 'recent', label: 'Recent weeks' },
              { value: 'full', label: 'Full range' },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={unit === (option.value === 'recent' ? 'week' : 'month')}
              onClick={() => choose(option.value)}
              className={cn(
                'rounded-sm px-2.5 py-1 text-xs font-medium transition-colors duration-120',
                unit === (option.value === 'recent' ? 'week' : 'month')
                  ? 'bg-primary-fill text-primary'
                  : 'text-muted hover:text-text',
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
        {unit === 'month' && (
          <span className="text-xs font-medium text-text">Activity by month</span>
        )}
      </div>

      <div
        role="img"
        aria-label={
          unit === 'week'
            ? `Project activity over the last 12 weeks: ${total} dated events${
                activity.undated > 0 ? `, ${activity.undated} without a date` : ''
              }.`
            : `Project activity by month: ${total} dated events across ${cells.length} ${
                cells.length === 1 ? 'month' : 'months'
              }${activity.undated > 0 ? `, ${activity.undated} without a date` : ''}.`
        }
        className="flex items-end gap-1"
      >
        {cells.map((cell) => (
          <span
            key={cell.key}
            title={`${cell.label}: ${cell.count} ${cell.count === 1 ? 'event' : 'events'}`}
            aria-hidden
            className={cn(
              'h-10 min-w-0 flex-1 rounded-sm border border-border/60 transition-colors duration-120',
              INTENSITY_CLASSES[intensity(cell.count, max)],
            )}
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>
          {unit === 'week'
            ? `${total} dated ${total === 1 ? 'event' : 'events'} in 12 weeks`
            : `${total} dated ${total === 1 ? 'event' : 'events'} by month`}
          {activity.undated > 0 && ` · ${activity.undated} without a date`}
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
          <span className="ml-1">
            {unit === 'week' ? 'events per week' : 'events per month'}
          </span>
        </span>
      </div>
    </div>
  )
}
