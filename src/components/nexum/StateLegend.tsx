import { evidenceStateOrder, evidenceStates } from '@/lib/evidence'
import { EvidenceStateIcon } from '@/components/ui/EvidenceStateIcon'
import { cn } from '@/lib/utils'
import type { EvidenceState } from '@/types/database'

interface StateLegendProps {
  /** When provided, the count for each state is shown beside its description. */
  counts?: Partial<Record<EvidenceState, number>>
  className?: string
}

export function StateLegend({ counts, className }: StateLegendProps) {
  return (
    <ul className={cn('space-y-3', className)}>
      {evidenceStateOrder.map((state) => {
        const meta = evidenceStates[state]

        return (
          <li key={state} className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2">
              <EvidenceStateIcon
                state={state}
                className={cn('mt-0.5 h-3.5 w-3.5', meta.textClassName)}
              />
              <div>
                <p className="text-sm font-medium text-text">{meta.label}</p>
                <p className="text-xs text-muted">{meta.description}</p>
              </div>
            </div>
            {counts && (
              <span className="font-mono text-sm font-semibold text-text">
                {counts[state] ?? 0}
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}
