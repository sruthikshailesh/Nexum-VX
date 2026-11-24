import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileOutput,
  Scale,
  Users,
} from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Card, CardContent } from '@/components/ui/Card'
import { Progress } from '@/components/ui/Progress'
import { SegmentedBar } from '@/components/ui/SegmentedBar'
import { Skeleton, SkeletonLines } from '@/components/ui/Skeleton'
import { StatCard } from '@/components/ui/StatCard'
import { Tooltip } from '@/components/ui/Tooltip'
import type { ProjectFacts } from '@/lib/overview/types'
import {
  formatPercent,
  linkCoverage,
  openConflicts,
  openFindingStates,
  openFindings,
  reviewProgress,
  verifiedShare,
} from '@/lib/overview/ratios'
import { UNASSIGNED_OWNER, workloadByOwner } from '@/lib/overview/workload'
import { evidenceSegments } from '@/lib/evidence'
import { OUTPUT_KINDS, OUTPUT_LABELS } from '@/lib/outputs'
import { cn } from '@/lib/utils'

interface CardProps {
  facts: ProjectFacts | null
  loading?: boolean
  className?: string
}

function RailCard({
  title,
  description,
  action,
  children,
  className,
}: {
  title: string
  description?: string
  action?: { label: string; to: string }
  children: React.ReactNode
  className?: string
}) {
  return (
    <Card className={className}>
      <CardContent className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-h3 font-semibold text-text">{title}</h2>
            {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
          </div>
          {action && (
            <Link
              to={action.to}
              className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary transition-colors hover:text-primary-hover"
            >
              {action.label}
              <ArrowRight aria-hidden className="h-3 w-3" />
            </Link>
          )}
        </div>
        {children}
      </CardContent>
    </Card>
  )
}

function RatioRow({
  label,
  value,
  hint,
}: {
  label: string
  value: number | null
  hint?: string
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3">
        {hint ? (
          <Tooltip content={hint}>
            <span className="text-sm text-text">{label}</span>
          </Tooltip>
        ) : (
          <span className="text-sm text-text">{label}</span>
        )}
        <span
          className={cn(
            'tabular font-mono text-sm font-semibold',
            value === null ? 'text-text-faint' : 'text-text',
          )}
        >
          {formatPercent(value)}
        </span>
      </div>
      <Progress
        value={value === null ? 0 : value * 100}
        label={label}
        className={value === null ? 'opacity-40' : undefined}
      />
    </div>
  )
}

/** Three real ratios plus the four-state evidence bar. */
export function HealthCard({ facts, loading = false, className }: CardProps) {
  if (loading || !facts) {
    return (
      <RailCard title="Knowledge health" className={className}>
        <SkeletonLines lines={4} />
      </RailCard>
    )
  }

  const states = openFindingStates(facts.findings)
  const coverage = linkCoverage(facts.records)

  return (
    <RailCard
      title="Knowledge health"
      description="Links, reviews and verification across this project."
      className={className}
    >
      <div className="space-y-3">
        <RatioRow
          label="Link coverage"
          value={coverage}
          hint="Records with at least one reference or blocked_by link"
        />
        <RatioRow label="Review progress" value={reviewProgress(facts.findings)} />
        <RatioRow label="Verified share" value={verifiedShare(facts.findings)} />
      </div>
      <div className="space-y-2">
        <SegmentedBar segments={evidenceSegments(states)} label="Findings by state" className="h-2" />
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
          <span>Verified {states.verified}</span>
          <span>Partial {states.partial}</span>
          <span>Conflicting {states.conflicting}</span>
          <span>Unknown {states.unknown}</span>
        </div>
      </div>
    </RailCard>
  )
}

export function ReviewQueueCard({
  facts,
  loading = false,
  findingsHref,
  className,
}: CardProps & { findingsHref: string }) {
  if (loading || !facts) {
    return (
      <RailCard title="Review queue" className={className}>
        <SkeletonLines lines={2} />
      </RailCard>
    )
  }

  if (!facts.reviews) {
    return (
      <RailCard title="Review queue" className={className}>
        <p className="text-sm text-muted">Review counts are unavailable.</p>
      </RailCard>
    )
  }

  return (
    <RailCard
      title="Review queue"
      description="Findings that need a human decision."
      action={{ label: 'Open queue', to: findingsHref }}
      className={className}
    >
      <dl className="grid grid-cols-2 gap-3">
        <div>
          <dt className="eyebrow">Pending</dt>
          <dd className="tabular mt-1 font-mono text-h3 font-semibold text-text">
            {facts.reviews.pending}
          </dd>
        </div>
        <div>
          <dt className="eyebrow">Needs re-review</dt>
          <dd
            className={cn(
              'tabular mt-1 font-mono text-h3 font-semibold',
              facts.reviews.needsRereview > 0 ? 'text-gold' : 'text-text',
            )}
          >
            {facts.reviews.needsRereview}
          </dd>
        </div>
      </dl>
    </RailCard>
  )
}

export function DecisionsCard({ facts, loading = false, className }: CardProps) {
  if (loading || !facts) {
    return (
      <RailCard title="Decisions" className={className}>
        <SkeletonLines lines={2} />
      </RailCard>
    )
  }

  if (!facts.decisions) {
    return (
      <RailCard title="Decisions" className={className}>
        <p className="text-sm text-muted">Decision counts are unavailable.</p>
      </RailCard>
    )
  }

  const confirmed = Math.max(0, facts.decisions.accepted - facts.decisions.openAccepted)
  const rows = [
    { label: 'To review', value: facts.decisions.openCandidates, attention: true },
    { label: 'Open', value: facts.decisions.openAccepted, attention: false },
    { label: 'Confirmed', value: confirmed, attention: false },
  ]

  return (
    <RailCard
      title="Decisions"
      description="Candidates and decisions from your records."
      action={{ label: 'Open', to: '/decisions' }}
      className={className}
    >
      <dl className="grid grid-cols-3 gap-3">
        {rows.map((row) => (
          <div key={row.label}>
            <dt className="eyebrow">{row.label}</dt>
            <dd
              className={cn(
                'tabular mt-1 font-mono text-h3 font-semibold',
                row.attention && row.value > 0 ? 'text-gold' : 'text-text',
              )}
            >
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
      <Link
        to="/decisions"
        className="inline-flex items-center gap-1 text-xs font-medium text-primary transition-colors hover:text-primary-hover"
      >
        <Scale aria-hidden className="h-3.5 w-3.5" />
        Review decisions
      </Link>
    </RailCard>
  )
}

export function OutputsCard({
  facts,
  loading = false,
  outputsHref,
  className,
}: CardProps & { outputsHref: string }) {
  if (loading || !facts) {
    return (
      <RailCard title="Outputs" className={className}>
        <SkeletonLines lines={3} />
      </RailCard>
    )
  }

  const byKind = new Map(facts.documents.map((document) => [document.kind, document]))

  return (
    <RailCard
      title="Outputs"
      description="Documents generated from reviewed findings."
      action={{ label: 'Open', to: outputsHref }}
      className={className}
    >
      <ul className="space-y-2">
        {OUTPUT_KINDS.map((kind) => {
          const document = byKind.get(kind)
          // Same hash comparison as the Outputs tab; null means "unknown", so
          // no badge is shown rather than guessing from timestamps.
          const outOfDate = document?.stale === true

          return (
            <li key={kind} className="flex flex-wrap items-center gap-2">
              <FileOutput aria-hidden className="h-3.5 w-3.5 shrink-0 text-text-faint" />
              <span className="min-w-0 flex-1 truncate text-sm text-text">
                {OUTPUT_LABELS[kind]}
              </span>
              {document ? (
                <Badge variant={document.status === 'accepted' ? 'verified' : 'neutral'}>
                  {document.status === 'accepted' ? 'Approved' : 'Draft'}
                </Badge>
              ) : (
                <span className="text-xs text-text-faint">Not generated</span>
              )}
              {outOfDate && <Badge variant="gold">Out of date</Badge>}
            </li>
          )
        })}
      </ul>
    </RailCard>
  )
}

export function WorkloadCard({ facts, loading = false, className }: CardProps) {
  if (loading || !facts) {
    return (
      <RailCard title="Workload by owner" className={className}>
        <SkeletonLines lines={3} />
      </RailCard>
    )
  }

  const summary = workloadByOwner(facts.records)
  const max = Math.max(...summary.buckets.map((bucket) => bucket.count), 1)

  if (summary.total === 0) {
    return (
      <RailCard title="Workload by owner" description="Open issues, tasks and pull requests." className={className}>
        <p className="text-sm text-muted">No open work assigned.</p>
      </RailCard>
    )
  }

  return (
    <RailCard
      title="Workload by owner"
      description="Open issues, tasks and unmerged pull requests."
      className={className}
    >
      <ul className="space-y-2.5">
        {summary.buckets.map((bucket) => (
          <li key={bucket.owner} className="space-y-1">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="flex min-w-0 items-center gap-1.5 text-text">
                <Users aria-hidden className="h-3 w-3 shrink-0 text-text-faint" />
                <span className="truncate">
                  {bucket.owner === UNASSIGNED_OWNER ? 'Unassigned' : bucket.owner}
                </span>
              </span>
              <span className="tabular font-mono text-xs text-muted">{bucket.count}</span>
            </div>
            <Progress value={(bucket.count / max) * 100} label={`${bucket.owner} open work`} />
          </li>
        ))}
      </ul>
      {summary.more > 0 && (
        <p className="text-xs text-muted">
          {summary.more} more {summary.more === 1 ? 'owner' : 'owners'}
        </p>
      )}
    </RailCard>
  )
}

/** Four headline numbers. Open conflicts stays the single gold card. */
export function OverviewStats({
  facts,
  loading = false,
  decisionsHref = '/decisions',
  findingsHref,
  className,
}: CardProps & { decisionsHref?: string; findingsHref: string }) {
  if (loading || !facts) {
    return (
      <div className={cn('grid grid-cols-2 gap-3 xl:grid-cols-4', className)}>
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-[104px]" />
        ))}
      </div>
    )
  }

  const open = openFindings(facts.findings)
  const conflicts = openConflicts(facts.findings).length
  const toReview = facts.decisions?.openCandidates ?? null

  return (
    <div className={cn('grid grid-cols-2 gap-3 xl:grid-cols-4', className)}>
      <StatCard label="Records" value={facts.records.length} hint="In this project" />
      <Link to={findingsHref} className="block">
        <StatCard label="Open findings" value={open.length} hint="Unresolved" />
      </Link>
      <Link to={decisionsHref} className="block">
        <StatCard
          label="Decisions to review"
          value={toReview ?? '—'}
          hint={toReview === null ? 'Unavailable' : 'Candidates waiting'}
        />
      </Link>
      <Link to={findingsHref} className="block">
        <StatCard
          label="Open conflicts"
          value={conflicts}
          hint={conflicts > 0 ? 'Need a decision' : 'Nothing conflicting'}
          tone="gold"
          icon={<AlertTriangle aria-hidden className="h-4 w-4" />}
          footer={
            conflicts === 0 ? (
              <span className="inline-flex items-center gap-1 text-xs text-muted">
                <CheckCircle2 aria-hidden className="h-3 w-3" /> Clear
              </span>
            ) : undefined
          }
        />
      </Link>
    </div>
  )
}
