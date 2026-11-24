import { describe, it, expect } from 'vitest'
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

describe('hashSeed', () => {
  it('same set same seed', () => {
    expect(hashSeed(['B', 'A'])).toBe(hashSeed(['A', 'B']))
  })
})