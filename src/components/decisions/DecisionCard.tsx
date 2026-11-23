import { useCallback } from 'react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'
import { Kbd } from '@/components/ui/Kbd'
import { RecordChip } from '@/components/nexum/RecordChip'
import {
  kindChip,
  statusChip,
  strengthChip,
  implementationChip,
  toneClasses,
} from './helpers'
import type { DecisionItem } from '@/lib/api/decisions'

interface DecisionCardProps {
  item: DecisionItem
  selected: boolean
  onOpen: (id: string) => void
  onAccept: (id: string) => void
  onEdit: (id: string) => void
  onReject: (id: string) => void
  onSupersede: (id: string) => void
  onOpenRef: (refId: string) => void
  onOpenFinding: (id: string) => void
}

export function DecisionCard({
  item,
  selected,
  onOpen,
  onAccept,
  onEdit,
  onReject,
  onSupersede,
  onOpenRef,
  onOpenFinding,
}: DecisionCardProps) {
  const handleOpen = useCallback(() => onOpen(item.id), [onOpen, item.id])

  const kind = kindChip(item.kind)
  const status = statusChip(item.status)
  const strength = strengthChip(item.strength)
  const impl = implementationChip(item.implementationStatus)

  return (
    <Card
      interactive
      onClick={handleOpen}
      className={cn(
        'transition-shadow',
        selected && 'ring-2 ring-primary ring-offset-2 ring-offset-bg',
      )}
    >
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <h3 className="text-base font-semibold text-text">{item.title}</h3>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
              {item.decidedAt && <span>{item.decidedAt}</span>}
              {item.owner && <span>Recorded by {item.owner}</span>}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-xs', toneClasses(kind.tone))}>
              {kind.label}
            </span>
            <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-xs', toneClasses(status.tone))}>
              {status.label}
            </span>
            {strength && (
              <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-xs', toneClasses(strength.tone))}>
                {strength.label}
              </span>
            )}
          </div>
        </div>

        {item.sources.length > 0 && (
          <blockquote className="border-l-2 border-border pl-3 text-sm italic text-text-muted">
            {item.sources[0].excerpt ?? item.title}
            <div className="mt-2 flex flex-wrap gap-1.5 not-italic">
              {item.sources.map((source) => (
                <RecordChip key={source.recordId} refId={source.refId} onOpen={onOpenRef} />
              ))}
            </div>
          </blockquote>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-xs', toneClasses(impl.tone))}>
            {impl.label}
          </span>
          {item.implementation.map((link) => (
            <RecordChip key={link.recordId} refId={link.refId} onOpen={onOpenRef} />
          ))}
        </div>

        {item.relatedFindings.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted">Related findings:</span>
            {item.relatedFindings.map((finding) => (
              <button
                key={finding.id}
                type="button"
                onClick={(event) => {
                  event.stopPropagation()
                  onOpenFinding(finding.id)
                }}
                className="rounded-full border border-border bg-surface-2 px-2 py-0.5 text-fine text-primary hover:border-primary"
              >
                {finding.title}
              </button>
            ))}
          </div>
        )}

        <p className="text-sm text-text-muted">
          <span className="font-medium text-text">Rationale:</span>{' '}
          {item.rationale?.trim() ? item.rationale : 'not recorded in the records'}
        </p>

        {item.caveat && (
          <p className="rounded-md border border-accent/40 bg-accent-soft px-3 py-2 text-xs text-accent">
            {item.caveat}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {item.status === 'candidate' && (
            <>
              <Button
                size="sm"
                onClick={(event) => {
                  event.stopPropagation()
                  onAccept(item.id)
                }}
              >
                Accept <Kbd>A</Kbd>
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={(event) => {
                  event.stopPropagation()
                  onEdit(item.id)
                }}
              >
                Edit <Kbd>E</Kbd>
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={(event) => {
                  event.stopPropagation()
                  onReject(item.id)
                }}
              >
                Reject <Kbd>R</Kbd>
              </Button>
            </>
          )}
          {item.status === 'accepted' && (
            <>
              <Button
                size="sm"
                variant="secondary"
                onClick={(event) => {
                  event.stopPropagation()
                  onEdit(item.id)
                }}
              >
                Edit <Kbd>E</Kbd>
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={(event) => {
                  event.stopPropagation()
                  onSupersede(item.id)
                }}
              >
                Supersede
              </Button>
            </>
          )}
          {item.status === 'rejected' && (
            <Button
              size="sm"
              variant="secondary"
              onClick={(event) => {
                event.stopPropagation()
                onReject(item.id)
              }}
            >
              Restore
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
