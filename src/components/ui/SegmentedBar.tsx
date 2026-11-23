import { cn } from '@/lib/utils'

export interface BarSegment {
  key: string
  label: string
  count: number
  /** Background token class for the filled part. */
  className: string
}

interface SegmentedBarProps {
  segments: BarSegment[]
  label: string
  className?: string
}

/** Proportional bar for the four evidence states. Zeros render an empty track. */
export function SegmentedBar({ segments, label, className }: SegmentedBarProps) {
  const total = segments.reduce((sum, segment) => sum + segment.count, 0)
  const description =
    total === 0
      ? `${label}: no findings`
      : `${label}: ${segments.map((segment) => `${segment.label} ${segment.count}`).join(', ')}`

  return (
    <div
      role="img"
      aria-label={description}
      className={cn(
        'motion-grow flex h-1.5 w-full overflow-hidden rounded-full bg-surface-2',
        className,
      )}
    >
      {total === 0 ? (
        <span aria-hidden className="h-full w-full bg-border" />
      ) : (
        segments
          .filter((segment) => segment.count > 0)
          .map((segment) => (
            <span
              key={segment.key}
              title={`${segment.label}: ${segment.count}`}
              className={cn('h-full', segment.className)}
              style={{ width: `${(segment.count / total) * 100}%` }}
            />
          ))
      )}
    </div>
  )
}
