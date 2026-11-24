import { useId, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { formatCount } from '@/lib/format'
import { useCountUp } from '@/hooks/useCountUp'

export type StatTone = 'default' | 'primary' | 'gold'

const TONE_CLASSES: Record<StatTone, string> = {
  default: 'text-text',
  primary: 'text-primary',
  gold: 'text-gold',
}

interface StatCardProps {
  label: string
  value: string | number
  hint?: string
  icon?: ReactNode
  tone?: StatTone
  footer?: ReactNode
  className?: string
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'default',
  footer,
  className,
}: StatCardProps) {
  const animated = useCountUp(typeof value === 'number' ? value : 0)
  return (
    <div
      className={cn(
        'card-hairline relative overflow-hidden rounded-lg border border-border bg-surface p-4 shadow-e1',
        tone === 'gold' && 'border-gold-border shadow-glow-gold-strong',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="eyebrow">{label}</p>
        {icon && (
          <span className="flex h-7 w-7 items-center justify-center rounded-md border border-gold-border/60 bg-gold-soft text-gold">
            {icon}
          </span>
        )}
      </div>
      <p className={cn('tabular mt-2 text-h2 font-semibold', TONE_CLASSES[tone])}>
        {typeof value === 'number' ? formatCount(animated) : value}
      </p>
      {hint && <p className="mt-0.5 text-small text-text-muted">{hint}</p>}
      {footer && <div className="mt-3">{footer}</div>}
    </div>
  )
}

interface SparklineProps {
  data: number[]
  label: string
  width?: number
  height?: number
  tone?: 'primary' | 'gold' | 'verified'
  className?: string
}

const STROKE_CLASSES = {
  primary: 'text-primary',
  gold: 'text-gold',
  verified: 'text-evidence-verified',
} as const

/** Small area chart; the gradient is derived from the current text colour. */
export function Sparkline({
  data,
  label,
  width = 120,
  height = 32,
  tone = 'primary',
  className,
}: SparklineProps) {
  const gradientId = useId().replace(/[^a-zA-Z0-9]/g, '')
  const max = Math.max(...data, 1)
  const min = Math.min(...data, 0)
  const span = max - min || 1
  const padding = 2
  const step = data.length > 1 ? (width - padding * 2) / (data.length - 1) : 0

  const points = data.map((value, index) => {
    const x = padding + index * step
    const y = height - padding - ((value - min) / span) * (height - padding * 2)
    return `${x.toFixed(2)},${y.toFixed(2)}`
  })

  const line = points.length > 0 ? `M${points.join(' L')}` : ''
  const area = points.length > 0 ? `${line} L${width - padding},${height} L${padding},${height} Z` : ''

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${width} ${height}`}
      className={cn('h-8 w-full', STROKE_CLASSES[tone], className)}
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.24" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      {area && <path d={area} fill={`url(#${gradientId})`} />}
      {line && (
        <path
          d={line}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          className="sparkline-draw"
        />
      )}
    </svg>
  )
}
