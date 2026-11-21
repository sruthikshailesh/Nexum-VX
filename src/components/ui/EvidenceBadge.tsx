import { evidenceStates } from '@/lib/evidence'
import { cn } from '@/lib/utils'
import type { EvidenceState } from '@/types'

interface EvidenceBadgeProps {
  state: EvidenceState
  className?: string
}

export function EvidenceBadge({ state, className }: EvidenceBadgeProps) {
  const { label, dotClassName, badgeClassName } = evidenceStates[state]

  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        badgeClassName,
        className,
      )}
    >
      <span aria-hidden className={cn('h-1.5 w-1.5 rounded-full', dotClassName)} />
      {label}
    </span>
  )
}
