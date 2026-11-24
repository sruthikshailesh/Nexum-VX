import type { HTMLAttributes } from 'react'
import { EvidenceStateIcon } from '@/components/ui/EvidenceStateIcon'
import { cn } from '@/lib/utils'
import type { EvidenceState } from '@/types'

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
  primary: 'border-primary-border bg-primary-fill text-primary',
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

const EVIDENCE_VARIANTS: BadgeVariant[] = ['verified', 'partial', 'conflicting', 'unknown']

export function Badge({ className, variant = 'neutral', children, ...props }: BadgeProps) {
  const evidenceState = EVIDENCE_VARIANTS.includes(variant)
    ? (variant as EvidenceState)
    : null

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-small font-medium',
        VARIANT_CLASSES[variant],
        className,
      )}
      {...props}
    >
      {evidenceState && <EvidenceStateIcon state={evidenceState} />}
      {children}
    </span>
  )
}
