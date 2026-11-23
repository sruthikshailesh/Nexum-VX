import { evidenceStates } from '@/lib/evidence'
import { cn } from '@/lib/utils'
import type { EvidenceState } from '@/types'

interface EvidenceBadgeProps {
  state: EvidenceState
  className?: string
}

export function EvidenceBadge({ state, className }: EvidenceBadgeProps) {
  const { label, textClassName, dotClassName, badgeClassName } = evidenceStates[state]

  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 rounded-full border px-2.5 py-0.5 text-small font-medium',
        badgeClassName,
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          'h-1.5 w-1.5 shrink-0 rounded-full shadow-[0_0_6px_0_currentColor]',
          textClassName,
          dotClassName,
        )}
      />
      {label}
    </span>
  )
}
