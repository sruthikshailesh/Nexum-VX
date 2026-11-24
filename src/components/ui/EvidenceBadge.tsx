import { evidenceStates } from '@/lib/evidence'
import { EvidenceStateIcon } from '@/components/ui/EvidenceStateIcon'
import { cn } from '@/lib/utils'
import type { EvidenceState } from '@/types'

interface EvidenceBadgeProps {
  state: EvidenceState
  className?: string
}

export function EvidenceBadge({ state, className }: EvidenceBadgeProps) {
  const { label, textClassName, badgeClassName } = evidenceStates[state]

  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 rounded-full border px-2.5 py-0.5 text-small font-medium',
        badgeClassName,
        className,
      )}
    >
      <EvidenceStateIcon state={state} className={cn('h-3 w-3', textClassName)} />
      {label}
    </span>
  )
}
