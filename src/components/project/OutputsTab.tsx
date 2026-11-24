import { useCallback, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bot, ClipboardList, FileText, type LucideIcon } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/Card'
import { ErrorState } from '@/components/ui/ErrorState'
import { Skeleton } from '@/components/ui/Skeleton'
import { useCachedResource } from '@/hooks/useCachedResource'
import { useToast } from '@/hooks/useToast'
import { cacheKeys } from '@/lib/api/cache'
import { getApiErrorMessage } from '@/lib/api/client'
import { beginActivity } from '@/lib/activity'
import { generateDocument, getOutputsOverview } from '@/lib/api/documents'
import { formatDate } from '@/lib/format'
import { staggerStyle } from '@/lib/motion'
import { OUTPUT_DESCRIPTIONS, OUTPUT_LABELS, OUTPUT_KINDS } from '@/lib/outputs'
import { projectTabPath } from '@/lib/projectTabs'
import type { DocKind, DocumentRow, Json } from '@/types/database'

const KIND_ICONS: Record<DocKind, LucideIcon> = {
  handover: ClipboardList,
  feature_doc: FileText,
  agent_context: Bot,
}

interface DocumentStats {
  recordsUsed: number
  findingsUsed: number
  accepted: number
  corrected: number
  pendingExcluded: number
}

function readStats(value: Json): DocumentStats | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null
  }

  const record = value as Record<string, Json | undefined>
  const number = (key: string) =>
    typeof record[key] === 'number' ? (record[key] as number) : 0

  return {
    recordsUsed: number('recordsUsed'),
    findingsUsed: number('findingsUsed'),
    accepted: number('accepted'),
    corrected: number('corrected'),
    pendingExcluded: number('pendingExcluded'),
  }
}

function latestVersions(documents: DocumentRow[], kind: DocKind): DocumentRow[] {
  return documents
    .filter((document) => document.kind === kind)
    .sort((a, b) => b.version - a.version || b.created_at.localeCompare(a.created_at))
}

function currentVersion(documents: DocumentRow[], kind: DocKind): DocumentRow | null {
  const versions = latestVersions(documents, kind)
  return versions.find((document) => !document.superseded) ?? versions[0] ?? null
}

function approvedVersion(documents: DocumentRow[], kind: DocKind): DocumentRow | null {
  return (
    latestVersions(documents, kind).find((document) => document.status === 'accepted') ?? null
  )
}

interface OutputsTabProps {
  projectId: string
}

export function OutputsTab({ projectId }: OutputsTabProps) {
  const navigate = useNavigate()
  const { toast } = useToast()
  const [working, setWorking] = useState<DocKind | null>(null)

  const load = useCallback(() => getOutputsOverview(projectId), [projectId])
  const resource = useCachedResource(cacheKeys.documents(projectId), load, 'Outputs')

  const handleGenerate = useCallback(
    async (kind: DocKind) => {
      const endActivity = beginActivity()
      setWorking(kind)

      try {
        const document = await generateDocument(projectId, kind)
        toast({
          title: 'Draft generated',
          description: `${OUTPUT_LABELS[kind]} v${document.version} is ready to review.`,
        })
        resource.refresh()
        navigate(`/projects/${projectId}/outputs/${document.id}`)
      } catch (error) {
        console.error('[outputs] generation failed', error)
        toast({
          title: 'Could not generate the document',
          description: getApiErrorMessage(error),
          variant: 'error',
        })
      } finally {
        endActivity()
        setWorking(null)
      }
    },
    [navigate, projectId, resource, toast],
  )

  if (resource.error) {
    return (
      <ErrorState
        title="Outputs could not be loaded"
        message={resource.error}
        onRetry={resource.refresh}
      />
    )
  }

  if (resource.loading || !resource.data) {
    return (
      <div className="grid gap-3 md:grid-cols-3">
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </div>
    )
  }

  const { input, documents, staleByKind } = resource.data
  const reviewed = input.reviewedFindings
  const reviewedCount = reviewed.length
  const acceptedCount = reviewed.filter(
    (finding) => finding.review_status === 'accepted',
  ).length
  const correctedCount = reviewed.filter(
    (finding) => finding.review_status === 'corrected',
  ).length

  return (
    <div className="space-y-5">
      {input.pendingCount > 0 && (
        <div className="space-y-2 rounded-xl border border-gold-border bg-gold-soft px-4 py-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium text-text">
              {input.pendingCount} {input.pendingCount === 1 ? 'finding is' : 'findings are'} still
              pending review and are not included.
            </p>
            <Link
              to={projectTabPath(projectId, 'findings')}
              className="font-medium text-primary transition-colors hover:text-primary-hover"
            >
              Review them first
            </Link>
          </div>
          <div className="rounded-lg border border-gold-border/60 bg-bg/40 px-3 py-2">
            <p className="text-micro font-semibold uppercase tracking-wider text-gold">
              Not included: pending review ({input.pendingCount})
            </p>
            <p className="mt-1 text-xs text-muted">
              {input.pendingTitles.slice(0, 6).join(' · ')}
              {input.pendingTitles.length > 6
                ? ` · and ${input.pendingTitles.length - 6} more`
                : ''}
            </p>
          </div>
        </div>
      )}

      {reviewedCount === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary-border bg-primary-fill px-4 py-3 text-sm">
          <p className="font-medium text-text">
            Outputs are built from reviewed findings. Review findings first.
          </p>
          <Link
            to={projectTabPath(projectId, 'findings')}
            className="font-medium text-primary transition-colors hover:text-primary-hover"
          >
            Open the findings queue
          </Link>
        </div>
      )}

      <div className="motion-stagger grid gap-3 md:grid-cols-3">
        {OUTPUT_KINDS.map((kind, index) => {
          const Icon = KIND_ICONS[kind]
          const latest = currentVersion(documents, kind)
          const approved = approvedVersion(documents, kind)
          const stale = Boolean(latest && staleByKind[kind])
          const stats = latest ? readStats(latest.stats) : null
          const included = stats?.findingsUsed ?? reviewedCount
          const accepted = stats?.accepted ?? acceptedCount
          const corrected = stats?.corrected ?? correctedCount
          const pending = stats?.pendingExcluded ?? input.pendingCount

          return (
            <Card key={kind} style={staggerStyle(index)} className="flex flex-col">
              <CardContent className="flex flex-1 flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface-2 text-primary">
                      <Icon aria-hidden className="h-4 w-4" />
                    </span>
                    <CardTitle className="text-sm">{OUTPUT_LABELS[kind]}</CardTitle>
                  </div>
                  {!latest ? (
                    <Badge variant="neutral">Not generated</Badge>
                  ) : stale ? (
                    <span className="animate-fade-up">
                      <Badge variant="accent">Out of date</Badge>
                    </span>
                  ) : latest.status === 'accepted' ? (
                    <Badge variant="verified">Accepted v{latest.version}</Badge>
                  ) : (
                    <Badge variant="primary">Draft v{latest.version}</Badge>
                  )}
                </div>

                <CardDescription className="text-xs">
                  {OUTPUT_DESCRIPTIONS[kind]}
                </CardDescription>

                {stale && (
                  <p className="text-xs font-medium text-text-muted">Findings changed since generation</p>
                )}

                <dl className="space-y-1 text-xs text-muted">
                  <div className="flex justify-between gap-2">
                    <dt>Generated</dt>
                    <dd className="tabular text-text">
                      {latest ? formatDate(latest.generated_at) : 'Not yet'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt>Approved</dt>
                    <dd className="tabular text-text">
                      {approved?.approved_at ? formatDate(approved.approved_at) : 'Not yet'}
                    </dd>
                  </div>
                </dl>

                <p className="text-xs text-muted">
                  <span className="tabular font-medium text-text">{included}</span> findings included (
                  <span className="tabular">{accepted}</span> accepted,{' '}
                  <span className="tabular">{corrected}</span> corrected),{' '}
                  <span className="tabular font-medium text-text">{pending}</span> pending not included
                </p>

                <div className="mt-auto flex flex-wrap gap-2 pt-1">
                  <Button
                    size="sm"
                    onClick={() => void handleGenerate(kind)}
                    loading={working === kind}
                    disabled={working !== null && working !== kind}
                  >
                    {latest ? 'Regenerate' : 'Generate'}
                  </Button>
                  {latest && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => navigate(`/projects/${projectId}/outputs/${latest.id}`)}
                    >
                      Open
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
