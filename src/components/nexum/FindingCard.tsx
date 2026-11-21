import { EvidenceTrail, type EvidenceNode } from '@/components/nexum/EvidenceTrail'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/Card'
import { EvidenceBadge } from '@/components/ui/EvidenceBadge'
import { findingTypeLabels, reviewStatusLabels, reviewStatusVariants } from '@/lib/findings'
import type { EvidenceState, FindingType, ReviewStatus } from '@/types/database'

interface FindingCardProps {
  title: string
  state: EvidenceState
  type: FindingType
  summary: string
  trail: EvidenceNode[]
  recommendedAction: string
  reviewStatus: ReviewStatus
  onOpen?: (refId: string) => void
}

const REVIEW_HINT = 'Review arrives in a later phase'

export function FindingCard({
  title,
  state,
  type,
  summary,
  trail,
  recommendedAction,
  reviewStatus,
  onOpen,
}: FindingCardProps) {
  return (
    <Card>
      <CardHeader className="gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <EvidenceBadge state={state} />
          <Badge variant="neutral">{findingTypeLabels[type]}</Badge>
        </div>
        <CardTitle>{title}</CardTitle>
        <p className="text-sm text-muted">{summary}</p>
      </CardHeader>

      <CardContent className="space-y-4">
        <EvidenceTrail nodes={trail} onOpen={onOpen} />

        <div className="rounded-lg border border-border border-l-2 border-l-accent bg-bg p-3">
          <p className="text-[10px] font-medium uppercase tracking-wider text-accent">
            Recommended action
          </p>
          <p className="mt-1 text-sm text-text">{recommendedAction}</p>
        </div>
      </CardContent>

      <CardFooter className="justify-between gap-3">
        <Badge variant={reviewStatusVariants[reviewStatus]}>
          {reviewStatusLabels[reviewStatus]}
        </Badge>
        <div className="flex items-center gap-2">
          {(['Accept', 'Correct', 'Reject'] as const).map((label) => (
            <span key={label} title={REVIEW_HINT}>
              <Button variant="secondary" size="sm" disabled title={REVIEW_HINT}>
                {label}
              </Button>
            </span>
          ))}
        </div>
      </CardFooter>
    </Card>
  )
}
