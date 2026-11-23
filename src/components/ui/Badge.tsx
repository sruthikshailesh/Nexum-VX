import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

export type BadgeVariant =
  | 'neutral'
  | 'primary'
  | 'accent'
  | 'gold'
  | 'verified'
  | 'partial'
  | 'conflicting'
  | 'unknown'

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'border-border bg-surface-2 text-text-muted',
  primary: 'border-primary-border bg-primary-soft text-primary',
  accent: 'border-gold-border bg-gold-soft text-gold',
  gold: 'border-gold-border bg-gold-soft text-gold',
  verified: 'border-evidence-verified-border bg-evidence-verified-soft text-evidence-verified',
  partial: 'border-evidence-partial-border bg-evidence-partial-soft text-evidence-partial',
  conflicting:
    'border-evidence-conflicting-border bg-evidence-conflicting-soft text-evidence-conflicting',
  unknown: 'border-evidence-unknown-border bg-evidence-unknown-soft text-evidence-unknown',
}

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant
}

export function Badge({ className, variant = 'neutral', ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-small font-medium',
        VARIANT_CLASSES[variant],
        className,
      )}
      {...props}
    />
  )
}
