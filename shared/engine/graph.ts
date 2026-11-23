import { normaliseRef, findRefs } from './refs.ts'

export type Graph = {
  adjacency: Map<string, Set<string>>
  warnings: string[]
  edges: number
  componentOf: Map<string, number>
}

export type EdgeRecord = {
  ref_id: string | null
  title: string | null
  body: string | null
  metadata: Record<string, unknown> | null
}

function parseRefList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((v): v is string => typeof v === 'string').flatMap((v) => v.split(/[,;\s]+/))
  }
  if (typeof value === 'string') {
    return value.split(/[,;\s]+/)
  }
  return []
}

function metadataOf(record: { metadata: Record<string, unknown> | null }): Record<string, unknown> {
  return record.metadata && typeof record.metadata === 'object' && !Array.isArray(record.metadata)
    ? record.metadata
    : {}
}

/**
 * Shared edge-building logic used by both the engine graph and src/lib/links.ts
 * so the "links" count can never disagree with what the engine uses.
 *
 * An undirected edge exists if EITHER record lists the other in metadata.related
 * or metadata.blocked_by, or mentions it by ref ID in its title or body.
 */
export function buildEdges(records: EdgeRecord[]): { edges: Set<string>; warnings: string[] } {
  const byRef = new Map<string, boolean>()
  for (const r of records) {
    if (r.ref_id) byRef.set(r.ref_id, true)
  }

  const edgeSet = new Set<string>()
  const warnings: string[] = []

  for (const rec of records) {
    if (!rec.ref_id) continue
    const meta = metadataOf(rec)
    // related
    for (const raw of parseRefList(meta.related)) {
      const ref = normaliseRef(raw.trim())
      if (!ref) continue
      if (!byRef.has(ref)) {
        if (ref !== rec.ref_id) warnings.push(`unresolved reference ${ref} in ${rec.ref_id}`)
        continue
      }
      if (ref === rec.ref_id) continue
      const key = rec.ref_id < ref ? `${rec.ref_id}|${ref}` : `${ref}|${rec.ref_id}`
      edgeSet.add(key)
    }
    // blocked_by
    for (const raw of parseRefList(meta.blocked_by)) {
      const ref = normaliseRef(raw.trim())
      if (!ref) continue
      if (!byRef.has(ref)) continue
      if (ref === rec.ref_id) continue
      const key = rec.ref_id < ref ? `${rec.ref_id}|${ref}` : `${ref}|${rec.ref_id}`
      edgeSet.add(key)
    }
    // refs in title/body
    const text = `${rec.title ?? ''} ${rec.body ?? ''}`
    for (const ref of findRefs(text)) {
      if (ref === rec.ref_id) continue
      if (!byRef.has(ref)) {
        warnings.push(`unresolved reference ${ref} in ${rec.ref_id}`)
        continue
      }
      const key = rec.ref_id < ref ? `${rec.ref_id}|${ref}` : `${ref}|${rec.ref_id}`
      edgeSet.add(key)
    }
  }

  return { edges: edgeSet, warnings }
}

export function buildGraph(records: { ref_id: string; title: string | null; body: string | null; metadata: Record<string, unknown> | null }[]): Graph {
  const byRef = new Map<string, boolean>()
  for (const r of records) {
    if (r.ref_id) byRef.set(r.ref_id, true)
  }

  const adjacency = new Map<string, Set<string>>()
  for (const r of records) {
    if (r.ref_id) adjacency.set(r.ref_id, new Set())
  }

  const { edges: edgeSet, warnings } = buildEdges(records as EdgeRecord[])

  for (const key of edgeSet) {
    const [a, b] = key.split('|')
    adjacency.get(a)?.add(b)
    adjacency.get(b)?.add(a)
  }

  // connected components
  const componentOf = new Map<string, number>()
  let compId = 0
  for (const ref of adjacency.keys()) {
    if (componentOf.has(ref)) continue
    const stack = [ref]
    componentOf.set(ref, compId)
    while (stack.length) {
      const cur = stack.pop() as string
      for (const nb of adjacency.get(cur) ?? []) {
        if (!componentOf.has(nb)) {
          componentOf.set(nb, compId)
          stack.push(nb)
        }
      }
    }
    compId++
  }

  return { adjacency, warnings, edges: edgeSet.size, componentOf }
}

export function neighbours(adjacency: Map<string, Set<string>>, ref: string, hops: number): Set<string> {
  const result = new Set<string>()
  if (hops <= 0) return result
  let frontier = new Set<string>([ref])
  const visited = new Set<string>([ref])
  for (let h = 0; h < hops; h++) {
    const next = new Set<string>()
    for (const cur of frontier) {
      for (const nb of adjacency.get(cur) ?? []) {
        if (!visited.has(nb)) {
          visited.add(nb)
          result.add(nb)
          next.add(nb)
        }
      }
    }
    frontier = next
    if (frontier.size === 0) break
  }
  return result
}

export function sameComponent(graph: Graph, a: string, b: string): boolean {
  const ca = graph.componentOf.get(a)
  const cb = graph.componentOf.get(b)
  return ca !== undefined && ca === cb
}