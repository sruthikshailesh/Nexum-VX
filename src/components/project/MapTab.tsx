import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Search, ZoomIn, ZoomOut, Maximize2, List } from 'lucide-react'
import { buildEdges } from '@shared/engine/graph.ts'
import type { EdgeRecord } from '@shared/engine/graph.ts'
import { listMapRecords, type MapRecord } from '@/lib/api/records'
import { listRecordFindingStates } from '@/lib/api/analysis'
import { layoutMap, nodeRadius, type MapEdge, type MapNode } from '@/lib/map/layout'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input } from '@/components/ui/Input'
import { Skeleton } from '@/components/ui/Skeleton'
import { cn } from '@/lib/utils'
import type { RecordType } from '@/types/database'

const RECORD_TYPE_COLORS: Record<RecordType, string> = {
  document: 'var(--color-text-muted)',
  meeting: 'var(--color-primary)',
  issue: 'var(--color-evidence-conflicting)',
  task: 'var(--color-evidence-partial)',
  pr: 'var(--color-evidence-verified)',
  commit: 'var(--color-text-faint)',
}

const RING_COLORS: Record<string, string> = {
  conflicting: 'var(--color-evidence-conflicting)',
  unknown: 'var(--color-evidence-unknown)',
  partial: 'var(--color-evidence-partial)',
  verified: 'var(--color-evidence-verified)',
}

interface MapTabProps {
  projectId: string
  onOpenRef: (refId: string) => void
}

export function MapTab({ projectId, onOpenRef }: MapTabProps) {
  const [records, setRecords] = useState<MapRecord[]>([])
  const [states, setStates] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [transform, setTransform] = useState({ scale: 1, x: 0, y: 0 })
  const [hovered, setHovered] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [activeTypes, setActiveTypes] = useState<Set<RecordType>>(new Set())
  const [onlyFindings, setOnlyFindings] = useState(false)
  const [showList, setShowList] = useState(false)
  const [focusRef, setFocusRef] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const draggingRef = useRef<{ startX: number; startY: number; baseX: number; baseY: number } | null>(null)

  useEffect(() => {
    let active = true
    void (async () => {
      setLoading(true)
      setError(null)
      try {
        const [recs, st] = await Promise.all([listMapRecords(projectId), listRecordFindingStates(projectId)])
        if (!active) return
        setRecords(recs)
        setStates(st as Record<string, string>)
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'Could not load records.')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [projectId])

  const { nodes, edges, adjacency } = useMemo(() => {
    const edgeRecords: EdgeRecord[] = records.map((record) => ({
      ref_id: record.ref_id,
      title: record.title,
      body: record.body,
      metadata: record.metadata as Record<string, unknown> | null,
    }))

    const { edges: edgeSet } = buildEdges(edgeRecords)

    const blockedSet = new Set<string>()
    for (const record of records) {
      const meta = record.metadata
      const blocked = (meta && typeof meta === 'object' && !Array.isArray(meta)
        ? (meta as Record<string, unknown>).blocked_by
        : null) as unknown
      const list = Array.isArray(blocked) ? blocked : typeof blocked === 'string' ? blocked.split(/[,;\s]+/) : []
      for (const raw of list) {
        const ref = String(raw).trim()
        if (!ref) continue
        const key = record.ref_id < ref ? `${record.ref_id}|${ref}` : `${ref}|${record.ref_id}`
        blockedSet.add(key)
      }
    }

    const degree = new Map<string, number>()
    for (const ref of records.map((r) => r.ref_id)) degree.set(ref, 0)
    const mapEdges: MapEdge[] = []
    for (const key of edgeSet) {
      const [a, b] = key.split('|')
      mapEdges.push({ a, b, blocked: blockedSet.has(key) })
      degree.set(a, (degree.get(a) ?? 0) + 1)
      degree.set(b, (degree.get(b) ?? 0) + 1)
    }

    const inputs = records.map((record) => ({
      ref: record.ref_id,
      type: record.type,
      title: record.title,
      links: degree.get(record.ref_id) ?? 0,
      state: (states[record.ref_id] as 'verified' | 'partial' | 'conflicting' | 'unknown' | undefined) ?? null,
    }))

    const filteredInputs =
      activeTypes.size > 0 ? inputs.filter((node) => activeTypes.has(node.type)) : inputs
    const findingsFiltered = onlyFindings ? filteredInputs.filter((node) => node.state !== null) : filteredInputs

    const { nodes: laidOut, edges: laidOutEdges } = layoutMap(findingsFiltered, mapEdges.filter((e) => {
      const refs = new Set(findingsFiltered.map((n) => n.ref))
      return refs.has(e.a) && refs.has(e.b)
    }))

    const adj = new Map<string, Set<string>>()
    for (const node of laidOut) adj.set(node.ref, new Set())
    for (const edge of laidOutEdges) {
      adj.get(edge.a)?.add(edge.b)
      adj.get(edge.b)?.add(edge.a)
    }

    return { nodes: laidOut, edges: laidOutEdges, adjacency: adj }
  }, [records, states, activeTypes, onlyFindings])

  const highlighted = hovered ?? focusRef
  const neighborSet = useMemo(() => {
    if (!highlighted) return new Set<string>()
    return new Set(adjacency.get(highlighted) ?? [])
  }, [highlighted, adjacency])

  const handleWheel = useCallback((event: React.WheelEvent<HTMLDivElement>) => {
    event.preventDefault()
    const delta = event.deltaY > 0 ? 0.9 : 1.1
    setTransform((current) => ({ ...current, scale: Math.min(4, Math.max(0.3, current.scale * delta)) }))
  }, [])

  const handleMouseDown = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    draggingRef.current = { startX: event.clientX, startY: event.clientY, baseX: transform.x, baseY: transform.y }
  }, [transform.x, transform.y])

  const handleMouseMove = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return
    const dx = event.clientX - draggingRef.current.startX
    const dy = event.clientY - draggingRef.current.startY
    setTransform((current) => ({ ...current, x: draggingRef.current!.baseX + dx, y: draggingRef.current!.baseY + dy }))
  }, [])

  const handleMouseUp = useCallback(() => {
    draggingRef.current = null
  }, [])

  const zoomBy = useCallback((factor: number) => {
    setTransform((current) => ({ ...current, scale: Math.min(4, Math.max(0.3, current.scale * factor)) }))
  }, [])

  const fit = useCallback(() => {
    setTransform({ scale: 1, x: 0, y: 0 })
  }, [])

  const toggleType = useCallback((type: RecordType) => {
    setActiveTypes((current) => {
      const next = new Set(current)
      if (next.has(type)) next.delete(type)
      else next.add(type)
      return next
    })
  }, [])

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<SVGGElement>, node: MapNode) => {
      if (event.key === 'Enter') {
        event.preventDefault()
        onOpenRef(node.ref)
      } else if (event.key === 'Escape') {
        setHovered(null)
        setFocusRef(null)
      } else if (event.key.startsWith('Arrow')) {
        event.preventDefault()
        const neighbors = [...(adjacency.get(node.ref) ?? [])]
        if (neighbors.length === 0) return
        const next = neighbors[0]
        setFocusRef(next)
      }
    },
    [adjacency, onOpenRef],
  )

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-[560px] w-full" />
      </div>
    )
  }

  if (error) {
    return <p className="text-sm text-muted">{error}</p>
  }

  if (records.length < 2 || edges.length === 0) {
    return (
      <EmptyState
        illustration="records"
        title="Add records with references to see how they connect"
        description="Records linked by ref IDs, related or blocked_by metadata appear here."
      />
    )
  }

  const types: RecordType[] = ['document', 'meeting', 'issue', 'task', 'pr', 'commit']

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-64">
          <Input
            label="Search"
            placeholder="ref or title"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            prefix={<Search aria-hidden className="h-4 w-4" />}
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {types.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => toggleType(type)}
              className={cn(
                'rounded-full border px-2 py-0.5 text-xs',
                activeTypes.has(type) ? 'border-primary bg-primary-fill text-primary' : 'border-border text-text-muted',
              )}
            >
              {type}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-1.5 text-xs text-text-muted">
          <input type="checkbox" checked={onlyFindings} onChange={(event) => setOnlyFindings(event.target.checked)} />
          Only records with findings
        </label>
        <div className="ml-auto flex gap-1.5">
          <Button size="sm" variant="secondary" onClick={() => zoomBy(1.2)} aria-label="Zoom in">
            <ZoomIn className="h-4 w-4" />
          </Button>
          <Button size="sm" variant="secondary" onClick={() => zoomBy(0.8)} aria-label="Zoom out">
            <ZoomOut className="h-4 w-4" />
          </Button>
          <Button size="sm" variant="secondary" onClick={fit} aria-label="Fit to view">
            <Maximize2 className="h-4 w-4" />
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setShowList((v) => !v)} aria-label="Show as list">
            <List className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {records.length > 300 && (
        <p className="text-xs text-gold">Showing the 300 most connected records</p>
      )}

      {showList ? (
        <ul className="space-y-1">
          {nodes
            .slice()
            .sort((a, b) => (a.ref < b.ref ? -1 : 1))
            .map((node) => (
              <li key={node.ref} className="flex items-center gap-2 text-sm">
                <button type="button" onClick={() => onOpenRef(node.ref)} className="font-mono text-primary hover:underline">
                  {node.ref}
                </button>
                <span className="text-text-muted">{node.title}</span>
                <span className="ml-auto text-xs text-text-faint">{node.links} links</span>
              </li>
            ))}
        </ul>
      ) : (
        <div
          ref={containerRef}
          className="relative h-[560px] w-full overflow-hidden rounded-lg border border-border bg-bg"
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        >
          <svg width="100%" height="100%" viewBox="0 0 800 560">
            <g transform={`translate(${transform.x},${transform.y}) scale(${transform.scale})`}>
              {edges.map((edge) => {
                const a = nodes.find((n) => n.ref === edge.a)
                const b = nodes.find((n) => n.ref === edge.b)
                if (!a || !b) return null
                const isHighlighted = highlighted && (edge.a === highlighted || edge.b === highlighted)
                const dimmed = highlighted && !isHighlighted
                return (
                  <line
                    key={`${edge.a}-${edge.b}`}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={isHighlighted ? 'var(--color-primary)' : 'var(--color-border)'}
                    strokeWidth={isHighlighted ? 2 : 1}
                    strokeDasharray={edge.blocked ? '4 3' : undefined}
                    opacity={dimmed ? 0.2 : 1}
                  />
                )
              })}
              {nodes.map((node) => {
                const isHighlighted = highlighted === node.ref
                const isNeighbor = neighborSet.has(node.ref)
                const dimmed = highlighted && !isHighlighted && !isNeighbor
                const r = nodeRadius(node.links)
                return (
                  <g
                    key={node.ref}
                    transform={`translate(${node.x},${node.y})`}
                    tabIndex={0}
                    role="button"
                    aria-label={`${node.ref} ${node.title}`}
                    onClick={() => onOpenRef(node.ref)}
                    onMouseEnter={() => setHovered(node.ref)}
                    onMouseLeave={() => setHovered(null)}
                    onKeyDown={(event) => handleKeyDown(event, node)}
                    style={{ cursor: 'pointer', outline: 'none' }}
                    opacity={dimmed ? 0.25 : 1}
                  >
                    {node.state && (
                      <circle r={r + 3} fill="none" stroke={RING_COLORS[node.state]} strokeWidth={2} />
                    )}
                    <circle r={r} fill={RECORD_TYPE_COLORS[node.type]} />
                    <text x={r + 4} y={4} fontSize={10} fill="var(--color-text-muted)">
                      {node.ref}
                    </text>
                  </g>
                )
              })}
            </g>
          </svg>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 text-xs text-text-muted">
        <span className="font-medium">Legend:</span>
        {(['document', 'meeting', 'issue', 'task', 'pr', 'commit'] as RecordType[]).map((type) => (
          <span key={type} className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: RECORD_TYPE_COLORS[type] }} />
            {type}
          </span>
        ))}
        <span className="ml-2">Rings: conflicting / unknown / partial / verified. Dashed = blocked_by.</span>
      </div>
    </div>
  )
}
