import { cn } from '@/lib/utils'

export interface ProgressProps {
  value: number
  max?: number
  label?: string
  tone?: 'primary' | 'gold' | 'verified'
  className?: string
}

const TONE_CLASSES = {
  primary: 'bg-primary',
  gold: 'bg-gold',
  verified: 'bg-evidence-verified',
} as const

export function Progress({ value, max = 100, label, tone = 'primary', className }: ProgressProps) {
  const clamped = Math.min(Math.max(value, 0), max)
  const percent = max === 0 ? 0 : (clamped / max) * 100

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={max}
      className={cn('flex h-1.5 w-full overflow-hidden rounded-full bg-surface-2', className)}
    >
      <span
        className={cn(
          'motion-grow block h-full rounded-full transition-[width] duration-280 ease-nexum',
          TONE_CLASSES[tone],
        )}
        style={{ width: `${percent}%` }}
      />
    </div>
  )
}
