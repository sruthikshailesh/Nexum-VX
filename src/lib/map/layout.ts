import { cyrb53 } from '@shared/engine/hash.ts'
import type { EvidenceState, RecordType } from '@/types/database'

export interface MapNodeInput {
  ref: string
  type: RecordType
  title: string
  links: number
  state: EvidenceState | null
}

export interface MapNode extends MapNodeInput {
  x: number
  y: number
}

export type MapEdgeKind = 'reference' | 'finding'

export interface MapEdge {
  a: string
  b: string
  blocked: boolean
  /** Reference/blocked_by edges are unchanged; finding edges are extra. */
  kind?: MapEdgeKind
  /** The finding's state, used to colour the dotted edge. */
  state?: EvidenceState | null
}

export interface MapLayoutOptions {
  width?: number
  height?: number
  iterations?: number
  cap?: number
}

const DEFAULT_WIDTH = 800
const DEFAULT_HEIGHT = 560
const DEFAULT_ITERATIONS = 80
const DEFAULT_CAP = 300

export function worstState(states: EvidenceState[]): EvidenceState | null {
  const priority: Record<EvidenceState, number> = {
    conflicting: 0,
    unknown: 1,
    partial: 2,
    verified: 3,
  }
  if (states.length === 0) return null
  return states.reduce((worst, current) =>
    priority[current] < priority[worst] ? current : worst,
  )
}

export function hashSeed(refs: string[]): number {
  const sorted = [...refs].sort()
  return parseInt(cyrb53(sorted.join('|')), 36)
}

export function selectCappedNodes<T extends { ref: string; links: number }>(
  nodes: T[],
  cap: number = DEFAULT_CAP,
): T[] {
  if (nodes.length <= cap) return [...nodes]
  const sorted = [...nodes].sort((a, b) => {
    if (b.links !== a.links) return b.links - a.links
    return a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0
  })
  return sorted.slice(0, cap)
}

function seededPosition(ref: string, width: number, height: number, seed: number): { x: number; y: number } {
  const h = parseInt(cyrb53(ref + ':' + String(seed)), 36)
  const x = (h % 1000) / 1000
  const y = (Math.floor(h / 1000) % 1000) / 1000
  return { x: x * width, y: y * height }
}

export function layoutMap(
  inputs: MapNodeInput[],
  edges: MapEdge[],
  options: MapLayoutOptions = {},
): { nodes: MapNode[]; edges: MapEdge[] } {
  const width = options.width ?? DEFAULT_WIDTH
  const height = options.height ?? DEFAULT_HEIGHT
  const iterations = options.iterations ?? DEFAULT_ITERATIONS
  const cap = options.cap ?? DEFAULT_CAP

  const cappedInputs = selectCappedNodes(inputs, cap)
  const selectedRefs = new Set(cappedInputs.map((node) => node.ref))
  const filteredEdges = edges.filter((edge) => selectedRefs.has(edge.a) && selectedRefs.has(edge.b))

  const seed = hashSeed(cappedInputs.map((node) => node.ref))

  const nodes: MapNode[] = cappedInputs.map((input) => {
    const pos = seededPosition(input.ref, width, height, seed)
    return { ...input, x: pos.x, y: pos.y }
  })

  const nodeIndex = new Map(nodes.map((node, index) => [node.ref, index]))
  const adjacency = new Map(nodes.map((node) => [node.ref, new Set<string>()]))
  for (const edge of filteredEdges) {
    adjacency.get(edge.a)?.add(edge.b)
    adjacency.get(edge.b)?.add(edge.a)
  }

  const repulsion = 1200
  const attraction = 0.008
  /** Finding relations are weak springs so related records sit closer. */
  const findingAttachment = 0.3
  const damping = 0.85
  const centerPull = 0.002

  const velocities = nodes.map(() => ({ vx: 0, vy: 0 }))

  for (let iteration = 0; iteration < iterations; iteration++) {
    const forces = nodes.map(() => ({ fx: 0, fy: 0 }))

    // repulsion
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const dx = nodes[j].x - nodes[i].x
        const dy = nodes[j].y - nodes[i].y
        const distSq = dx * dx + dy * dy + 0.01
        const dist = Math.sqrt(distSq)
        const force = repulsion / distSq
        const fx = (dx / dist) * force
        const fy = (dy / dist) * force
        forces[i].fx -= fx
        forces[i].fy -= fy
        forces[j].fx += fx
        forces[j].fy += fy
      }
    }

    // attraction along edges; finding relations pull at 30% strength
    for (const edge of filteredEdges) {
      const i = nodeIndex.get(edge.a)
      const j = nodeIndex.get(edge.b)
      if (i === undefined || j === undefined) continue
      const dx = nodes[j].x - nodes[i].x
      const dy = nodes[j].y - nodes[i].y
      const dist = Math.sqrt(dx * dx + dy * dy) + 0.01
      const strength = edge.kind === 'finding' ? attraction * findingAttachment : attraction
      const force = strength * (dist - 80)
      const fx = (dx / dist) * force
      const fy = (dy / dist) * force
      forces[i].fx += fx
      forces[i].fy += fy
      forces[j].fx -= fx
      forces[j].fy -= fy
    }

    // center pull
    for (let i = 0; i < nodes.length; i++) {
      forces[i].fx += (width / 2 - nodes[i].x) * centerPull
      forces[i].fy += (height / 2 - nodes[i].y) * centerPull
    }

    for (let i = 0; i < nodes.length; i++) {
      velocities[i].vx = (velocities[i].vx + forces[i].fx) * damping
      velocities[i].vy = (velocities[i].vy + forces[i].fy) * damping
      nodes[i].x += velocities[i].vx
      nodes[i].y += velocities[i].vy
      // keep in bounds
      nodes[i].x = Math.max(20, Math.min(width - 20, nodes[i].x))
      nodes[i].y = Math.max(20, Math.min(height - 20, nodes[i].y))
    }
  }

  return { nodes, edges: filteredEdges }
}

export function nodeRadius(links: number): number {
  return 8 + Math.min(links, 12) * 1.2
}
