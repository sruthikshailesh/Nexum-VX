import { GENERIC_TOKENS } from '../config.ts'
import type { Graph } from '../graph.ts'
import type { EngineRecord } from '../types.ts'

const MAX_CANDIDATES = 6

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 3 && !GENERIC_TOKENS.includes(t)),
  )
}

function distance(graph: Graph, a: string, b: string): number {
  if (a === b) return 0
  // BFS
  const visited = new Set<string>([a])
  const queue: { ref: string; d: number }[] = [{ ref: a, d: 0 }]
  while (queue.length) {
    const { ref, d } = queue.shift() as { ref: string; d: number }
    for (const nb of graph.adjacency.get(ref) ?? []) {
      if (nb === b) return d + 1
      if (!visited.has(nb)) {
        visited.add(nb)
        queue.push({ ref: nb, d: d + 1 })
      }
    }
  }
  return Number.POSITIVE_INFINITY
}

export function candidateRecords(
  claimSubject: string,
  sourceRef: string,
  records: EngineRecord[],
  graph: Graph,
): EngineRecord[] {
  const sourceRec = records.find((r) => r.ref_id === sourceRef)
  const subjectTokens = tokenize(claimSubject)
  const sourceComp = graph.componentOf.get(sourceRef)

  const candidates: EngineRecord[] = []
  for (const r of records) {
    if (!r.ref_id || r.ref_id === sourceRef) continue
    const sameComp = sourceComp !== undefined && graph.componentOf.get(r.ref_id) === sourceComp
    const text = `${r.title} ${r.body ?? ''}`
    const recTokens = tokenize(text)
    const shared = [...subjectTokens].some((t) => recTokens.has(t))
    if (sameComp || shared) candidates.push(r)
  }

  const scored = candidates.map((r) => {
    const d = distance(graph, sourceRef, r.ref_id)
    const text = `${r.title} ${r.body ?? ''}`
    const recTokens = tokenize(text)
    const overlap = [...subjectTokens].filter((t) => recTokens.has(t)).length
    const sourceDate = sourceRec?.occurred_at ? new Date(sourceRec.occurred_at).getTime() : 0
    const rDate = r.occurred_at ? new Date(r.occurred_at).getTime() : 0
    const dateDiff = sourceDate && rDate ? Math.abs(sourceDate - rDate) : Number.POSITIVE_INFINITY
    return { r, d, overlap, dateDiff }
  })

  scored.sort((a, b) => {
    if (a.d !== b.d) return a.d - b.d
    if (b.overlap !== a.overlap) return b.overlap - a.overlap
    return a.dateDiff - b.dateDiff
  })

  return scored.slice(0, MAX_CANDIDATES).map((s) => s.r)
}