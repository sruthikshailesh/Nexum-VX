import { Fragment } from 'react'
import { RecordChip } from '@/components/nexum/RecordChip'
import { cn } from '@/lib/utils'
import type { EvidenceStance } from '@/types/database'

export interface EvidenceNode {
  label: string
  refId: string
  excerpt?: string
  stance?: EvidenceStance
}

interface EvidenceTrailProps {
  nodes: EvidenceNode[]
  onOpen?: (refId: string) => void
  className?: string
}

/** Horizontal evidence chain on wide screens, stacked on small screens. */
export function EvidenceTrail({ nodes, onOpen, className }: EvidenceTrailProps) {
  return (
    <div
      role="list"
      aria-label="Evidence trail"
      className={cn('flex flex-col gap-2 sm:flex-row sm:items-stretch', className)}
    >
      {nodes.map((node, index) => (
        <Fragment key={`${node.refId}-${index}`}>
          {index > 0 && (
            <span
              aria-hidden
              className={cn(
                'h-3 w-px self-center rounded-full sm:h-px sm:w-5',
                node.stance === 'contradicts' ? 'bg-evidence-conflicting' : 'bg-border',
              )}
            />
          )}
          <div
            role="listitem"
            className="min-w-0 flex-1 rounded-lg border border-border bg-surface p-3"
          >
            <p className="text-[10px] font-medium uppercase tracking-wider text-muted">
              {node.label}
            </p>
            <div className="mt-1.5">
              <RecordChip refId={node.refId} onOpen={onOpen} />
            </div>
            {node.excerpt && <p className="mt-2 line-clamp-2 text-xs text-muted">{node.excerpt}</p>}
          </div>
        </Fragment>
      ))}
    </div>
  )
}
