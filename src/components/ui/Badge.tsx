import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

export type BadgeVariant =
  'neutral' | 'primary' | 'accent' | 'verified' | 'partial' | 'conflicting' | 'unknown'

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'border-border bg-surface-2 text-muted',
  primary: 'border-primary bg-surface-2 text-primary',
  accent: 'border-accent bg-surface-2 text-accent',
  verified: 'border-evidence-verified bg-surface-2 text-evidence-verified',
  partial: 'border-evidence-partial bg-surface-2 text-evidence-partial',
  conflicting: 'border-evidence-conflicting bg-surface-2 text-evidence-conflicting',
  unknown: 'border-evidence-unknown bg-surface-2 text-evidence-unknown',
}

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant
}

export function Badge({ className, variant = 'neutral', ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        VARIANT_CLASSES[variant],
        className,
      )}
      {...props}
    />
  )
}
