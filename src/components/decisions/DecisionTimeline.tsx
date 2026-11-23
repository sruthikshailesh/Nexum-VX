import { groupByMonth } from './helpers'
import { DecisionCard } from './DecisionCard'
import type { DecisionItem } from '@/lib/api/decisions'

interface DecisionTimelineProps {
  items: DecisionItem[]
  selectedId: string | null
  onOpen: (id: string) => void
  onAccept: (id: string) => void
  onEdit: (id: string) => void
  onReject: (id: string) => void
  onSupersede: (id: string) => void
  onOpenRef: (refId: string) => void
  onOpenFinding: (id: string) => void
}

export function DecisionTimeline(props: DecisionTimelineProps) {
  const groups = groupByMonth(props.items)
  return (
    <div className="space-y-6">
      {groups.map((group) => (
        <div key={group.month} className="relative pl-6">
          <div className="absolute left-2 top-0 h-full w-px bg-border" />
          <div className="absolute left-0 top-1 h-4 w-4 rounded-full border-2 border-primary bg-bg" />
          <h3 className="mb-3 text-sm font-semibold text-text">{group.month}</h3>
          <div className="space-y-3">
            {group.items.map((item) => (
              <DecisionCard
                key={item.id}
                item={item}
                selected={props.selectedId === item.id}
                onOpen={props.onOpen}
                onAccept={props.onAccept}
                onEdit={props.onEdit}
                onReject={props.onReject}
                onSupersede={props.onSupersede}
                onOpenRef={props.onOpenRef}
                onOpenFinding={props.onOpenFinding}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
