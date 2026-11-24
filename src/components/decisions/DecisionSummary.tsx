import { cn } from '@/lib/utils'
import type { DecisionCounts } from '@/lib/api/decisions'

export type SummaryFilter = 'confirmed' | 'review' | 'open' | 'code'

interface Tile {
  key: SummaryFilter
  label: string
  value: number
  tone: 'neutral' | 'purple' | 'gold' | 'green'
  goldAttention?: boolean
}

export function countsToTiles(counts: DecisionCounts): Tile[] {
  const confirmed = Math.max(0, counts.accepted - counts.openAccepted)
  const open = counts.openAccepted + counts.openCandidates
  return [
    { key: 'confirmed', label: 'Confirmed', value: confirmed, tone: 'green' },
    { key: 'review', label: 'To review', value: counts.candidates, tone: 'purple' },
    { key: 'open', label: 'Open questions', value: open, tone: 'gold', goldAttention: open > 0 },
    { key: 'code', label: 'Merged code recorded', value: counts.codeRecorded, tone: 'green' },
  ]
}

interface DecisionSummaryProps {
  counts: DecisionCounts
  active: SummaryFilter | null
  onChange: (filter: SummaryFilter | null) => void
}

export function DecisionSummary({ counts, active, onChange }: DecisionSummaryProps) {
  const tiles = countsToTiles(counts)
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {tiles.map((tile) => {
        const isActive = active === tile.key
        return (
          <button
            key={tile.key}
            type="button"
            onClick={() => onChange(isActive ? null : tile.key)}
            aria-pressed={isActive}
            className={cn(
              'rounded-lg border bg-surface p-4 text-left transition-colors',
              isActive
                ? 'border-primary ring-1 ring-gold-border'
                : 'border-border hover:border-primary-border',
            )}
          >
            <p className="eyebrow">{tile.label}</p>
            <p
              className={cn(
                'mt-1 text-2xl font-semibold tabular',
                tile.goldAttention ? 'text-accent' : 'text-text',
              )}
            >
              {tile.value}
            </p>
          </button>
        )
      })}
    </div>
  )
}
