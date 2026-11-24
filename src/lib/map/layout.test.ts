import { describe, it, expect } from 'vitest'
import { buildEdges } from '@shared/engine/graph.ts'
import { layoutMap, worstState, selectCappedNodes, hashSeed } from './layout'

describe('worstState', () => {
  it('returns null for empty', () => {
    expect(worstState([])).toBeNull()
  })
  it('picks conflicting over others', () => {
    expect(worstState(['verified', 'partial', 'conflicting'])).toBe('conflicting')
  })
  it('picks unknown when no conflicting', () => {
    expect(worstState(['verified', 'unknown'])).toBe('unknown')
  })
})

describe('selectCappedNodes', () => {
  it('returns all when under cap', () => {
    const nodes = [{ ref: 'A', links: 1 }, { ref: 'B', links: 2 }]
    expect(selectCappedNodes(nodes, 5)).toHaveLength(2)
  })
  it('caps by link count then ref', () => {
    const nodes = [
      { ref: 'A', links: 1 },
      { ref: 'B', links: 5 },
      { ref: 'C', links: 3 },
    ]
    const capped = selectCappedNodes(nodes, 2)
    expect(capped.map((n) => n.ref)).toEqual(['B', 'C'])
  })
})

describe('layoutMap', () => {
  it('is deterministic for identical input', () => {
    const inputs = [
      { ref: 'A', type: 'document' as const, title: 'A', links: 1, state: null },
      { ref: 'B', type: 'issue' as const, title: 'B', links: 1, state: 'conflicting' as const },
    ]
    const edges = [{ a: 'A', b: 'B', blocked: false }]
    const first = layoutMap(inputs, edges)
    const second = layoutMap(inputs, edges)
    expect(first.nodes.map((n) => ({ ref: n.ref, x: n.x, y: n.y }))).toEqual(
      second.nodes.map((n) => ({ ref: n.ref, x: n.x, y: n.y })),
    )
  })
  it('produces positions within bounds', () => {
    const inputs = [{ ref: 'A', type: 'document' as const, title: 'A', links: 0, state: null }]
    const result = layoutMap(inputs, [])
    expect(result.nodes[0].x).toBeGreaterThanOrEqual(0)
    expect(result.nodes[0].y).toBeGreaterThanOrEqual(0)
  })
})

const FINDING_NODES = [
  { ref: 'A', type: 'document' as const, title: 'A', links: 1, state: null },
  { ref: 'B', type: 'issue' as const, title: 'B', links: 1, state: null },
  { ref: 'C', type: 'task' as const, title: 'C', links: 0, state: 'conflicting' as const },
]

const REFERENCE_EDGES = [{ a: 'A', b: 'B', blocked: false }]

const FINDING_EDGES = [
  { a: 'B', b: 'C', blocked: false, kind: 'finding' as const, state: 'conflicting' as const },
]

function position(nodes: Array<{ ref: string; x: number; y: number }>, ref: string) {
  const node = nodes.find((candidate) => candidate.ref === ref)
  if (!node) throw new Error(`missing node ${ref}`)
  return node
}

function distance(
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

describe('layoutMap with finding relations', () => {
  it('is deterministic for identical input including finding edges', () => {
    const first = layoutMap(FINDING_NODES, [...REFERENCE_EDGES, ...FINDING_EDGES])
    const second = layoutMap(FINDING_NODES, [...REFERENCE_EDGES, ...FINDING_EDGES])

    expect(first.nodes).toEqual(second.nodes)
    expect(first.edges).toEqual(second.edges)
  })

  it('pulls a finding-related isolated node toward its related records', () => {
    const withFinding = layoutMap(FINDING_NODES, [...REFERENCE_EDGES, ...FINDING_EDGES])
    const withoutFinding = layoutMap(FINDING_NODES, REFERENCE_EDGES)

    expect(distance(position(withFinding.nodes, 'C'), position(withFinding.nodes, 'B'))).toBeLessThan(
      distance(position(withoutFinding.nodes, 'C'), position(withoutFinding.nodes, 'B')),
    )
  })

  it('reproduces the previous layout exactly when finding edges are off', () => {
    const previous = layoutMap(FINDING_NODES, REFERENCE_EDGES)
    const toggledOff = layoutMap(FINDING_NODES, [...REFERENCE_EDGES])

    expect(toggledOff.nodes).toEqual(previous.nodes)
    expect(toggledOff.edges).toEqual(previous.edges)
    expect(toggledOff.edges.some((edge) => edge.kind === 'finding')).toBe(false)
  })

  it('keeps finding edges out of the reference edge set', () => {
    const result = layoutMap(FINDING_NODES, [...REFERENCE_EDGES, ...FINDING_EDGES])

    expect(result.edges.filter((edge) => edge.kind !== 'finding')).toHaveLength(1)
    expect(result.edges.filter((edge) => edge.kind === 'finding')).toHaveLength(1)
  })
})

describe('engine edge set', () => {
  it('stays reference and blocked_by only, regardless of finding relations', () => {
    const records = [
      {
        ref_id: 'DOC-001',
        title: 'Architecture',
        body: 'Mentions ISSUE-005 in passing.',
        metadata: null,
      },
      {
        ref_id: 'ISSUE-005',
        title: 'Remove Elasticsearch',
        body: null,
        metadata: { blocked_by: ['TASK-001'] },
      },
      { ref_id: 'TASK-001', title: 'Backfill index', body: null, metadata: null },
    ]

    expect([...buildEdges(records).edges].sort()).toEqual([
      'DOC-001|ISSUE-005',
      'ISSUE-005|TASK-001',
    ])
  })
})

describe('hashSeed', () => {
  it('same set same seed', () => {
    expect(hashSeed(['B', 'A'])).toBe(hashSeed(['A', 'B']))
  })
})