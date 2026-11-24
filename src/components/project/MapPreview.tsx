import { useCallback, useMemo } from 'react'
import { ArrowRight, Network } from 'lucide-react'
import { buildEdges } from '@shared/engine/graph.ts'
import type { EdgeRecord } from '@shared/engine/graph.ts'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { useCachedResource } from '@/hooks/useCachedResource'
import { cacheKeys } from '@/lib/api/cache'
import { listMapFindings } from '@/lib/api/analysis'
import { listMapRecords } from '@/lib/api/records'
import { layoutMap, nodeRadius, type MapEdge, type MapNode } from '@/lib/map/layout'
import { cn } from '@/lib/utils'
import type { EvidenceState, RecordType } from '@/types/database'

const TYPE_COLORS: Record<RecordType, string> = {
  document: 'var(--color-text-muted)',
  meeting: 'var(--color-primary)',
  issue: 'var(--color-evidence-conflicting)',
  task: 'var(--color-evidence-partial)',
  pr: 'var(--color-evidence-verified)',
  commit: 'var(--color-text-faint)',
}

const RING_COLORS: Record<EvidenceState, string> = {
  conflicting: 'var(--color-evidence-conflicting)',
  unknown: 'var(--color-evidence-unknown)',
  partial: 'var(--color-evidence-partial)',
  verified: 'var(--color-evidence-verified)',
}

const WIDTH = 640
const HEIGHT = 320

/** The static figure alone, reused by the dev gallery with fixture layouts. */
export function MapPreviewFigure({
  nodes,
  edges,
  className,
}: {
  nodes: MapNode[]
  edges: MapEdge[]
  className?: string
}) {
  return (
    <div className={cn('overflow-hidden rounded-lg border border-border bg-bg', className)}>
      <svg
        role="img"
        aria-label="Static preview of the project knowledge map"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="h-[240px] w-full"
      >
        {edges
          .filter((edge) => edge.kind === 'finding')
          .map((edge) => {
            const a = nodes.find((node) => node.ref === edge.a)
            const b = nodes.find((node) => node.ref === edge.b)
            if (!a || !b) return null
            return (
              <line
                key={`finding-${edge.a}|${edge.b}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={RING_COLORS[edge.state ?? 'unknown']}
                strokeWidth={1}
                strokeDasharray="2 4"
                opacity={0.75}
              />
            )
          })}
        {edges
          .filter((edge) => edge.kind !== 'finding')
          .map((edge) => {
            const a = nodes.find((node) => node.ref === edge.a)
            const b = nodes.find((node) => node.ref === edge.b)
            if (!a || !b) return null
            return (
              <line
                key={`${edge.a}|${edge.b}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke="var(--color-border)"
                strokeWidth={1}
              />
            )
          })}
        {nodes.map((node) => (
          <g key={node.ref} transform={`translate(${node.x},${node.y})`}>
            {node.state && (
              <circle
                r={nodeRadius(node.links) + 2.5}
                fill="none"
                stroke={RING_COLORS[node.state]}
                strokeWidth={1.5}
              />
            )}
            <circle r={nodeRadius(node.links)} fill={TYPE_COLORS[node.type]} />
          </g>
        ))}
      </svg>
    </div>
  )
}

interface MapPreviewProps {
  projectId: string
  onOpenMap: () => void
}

/**
 * Static, non-interactive render of the Knowledge Map layout. It uses the same
 * layout module and edge builder as the full map, with no animation.
 */
export function MapPreview({ projectId, onOpenMap }: MapPreviewProps) {
  const load = useCallback(async () => {
    const [records, findings] = await Promise.all([
      listMapRecords(projectId),
      listMapFindings(projectId),
    ])
    return { records, findings }
  }, [projectId])

  const resource = useCachedResource(
    cacheKeys.mapPreview(projectId),
    load,
    'Knowledge map',
  )

  const layout = useMemo(() => {
    if (!resource.data) return null

    const { records, findings } = resource.data
    const edgeRecords: EdgeRecord[] = records.map((record) => ({
      ref_id: record.ref_id,
      title: record.title,
      body: record.body,
      metadata: record.metadata as Record<string, unknown> | null,
    }))

    const { edges: edgeSet } = buildEdges(edgeRecords)
    const degree = new Map<string, number>()
    for (const record of records) degree.set(record.ref_id, 0)

    const edges: MapEdge[] = []
    for (const key of edgeSet) {
      const [a, b] = key.split('|')
      edges.push({ a, b, blocked: false })
      degree.set(a, (degree.get(a) ?? 0) + 1)
      degree.set(b, (degree.get(b) ?? 0) + 1)
    }

    const referenceKeys = new Set(edges.map((edge) => [edge.a, edge.b].sort().join('|')))
    const findingEdges: MapEdge[] = findings.relations
      .filter((relation) => !referenceKeys.has([relation.a, relation.b].sort().join('|')))
      .map((relation) => ({
        a: relation.a,
        b: relation.b,
        blocked: false,
        kind: 'finding',
        state: relation.state,
      }))

    const inputs = records.map((record) => ({
      ref: record.ref_id,
      type: record.type,
      title: record.title,
      links: degree.get(record.ref_id) ?? 0,
      state: findings.states[record.ref_id] ?? null,
    }))

    return layoutMap(inputs, [...findingEdges, ...edges], {
      width: WIDTH,
      height: HEIGHT,
      iterations: 60,
      cap: 160,
    })
  }, [resource.data])

  const loading = resource.loading
  const empty = layout !== null && (layout.nodes.length < 2 || layout.edges.length === 0)

  return (
    <Card>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-h3 font-semibold text-text">
              <Network aria-hidden className="h-4 w-4 text-text-muted" />
              Knowledge map
            </h2>
            <p className="mt-0.5 text-sm text-text-muted">
              How records connect by references, blocked_by links and shared findings.
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={onOpenMap}>
            Open map
            <ArrowRight aria-hidden className="h-3.5 w-3.5" />
          </Button>
        </div>

        {loading ? (
          <Skeleton className="h-[240px] w-full" />
        ) : resource.error ? (
          <div className="space-y-2">
            <p className="text-sm text-muted">{resource.error}</p>
            <Button size="sm" variant="secondary" onClick={resource.refresh}>
              Retry
            </Button>
          </div>
        ) : empty ? (
          <p className="py-10 text-center text-sm text-muted">
            Add at least two records with references to see the map.
          </p>
        ) : (
          <MapPreviewFigure nodes={layout?.nodes ?? []} edges={layout?.edges ?? []} />
        )}

        <p className="text-xs text-muted">
          Node colour is the record type. A ring shows its worst open finding state.
          Dotted lines are records seen together in a finding.
        </p>
      </CardContent>
    </Card>
  )
}
