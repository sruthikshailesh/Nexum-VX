import type { RuleContext } from '../types.ts'
import type { EngineFinding } from '../types.ts'
import { TERMINAL_STATUSES } from '../config.ts'
import { normaliseStatus } from '../config.ts'
import { T } from '../templates.ts'
import { cyrb53 } from '../hash.ts'

function isMergedStatus(status: string | null): boolean {
  const n = normaliseStatus(status)
  return n === 'merged' || TERMINAL_STATUSES.includes(n)
}

function hasDeploymentMarker(rec: { title: string; body: string | null }): boolean {
  const text = `${rec.title} ${rec.body ?? ''}`.toLowerCase()
  const markers = ['deploy', 'deployed', 'deployment', 'released', 'release', 'rolled out', 'rollout', 'production', 'went live', 'shipped']
  return markers.some((m) => text.includes(m))
}

export function verifiedResolution(ctx: RuleContext): EngineFinding[] {
  const findings: EngineFinding[] = []
  const { records, byRef, graph } = ctx

  for (const rec of records) {
    if (!rec.ref_id) continue
    if (rec.type !== 'issue' && rec.type !== 'task') continue
    if (!TERMINAL_STATUSES.includes(normaliseStatus(rec.status))) continue

    const linkedPrs = [...(graph.adjacency.get(rec.ref_id) ?? new Set())].filter(
      (r) => byRef.get(r)?.type === 'pr',
    )
    const mergedPrs = linkedPrs.filter((p) => isMergedStatus(byRef.get(p)?.status ?? null))
    if (mergedPrs.length === 0) continue

    const anchors = [rec.ref_id, ...mergedPrs].sort()

    // connected records for deployment marker
    const comp = graph.componentOf.get(rec.ref_id)
    const connectedRefs = [...graph.componentOf.entries()]
      .filter(([, c]) => c === comp)
      .map(([r]) => r)
    const hasDeployment = connectedRefs.some((r) => {
      const row = byRef.get(r)
      return row ? hasDeploymentMarker(row) : false
    })

    // evidence: issue, merged PRs, linked commits, linked meetings
    const evRefs: string[] = [rec.ref_id, ...mergedPrs]
    const directNeighbours = [...(graph.adjacency.get(rec.ref_id) ?? new Set())]
    for (const n of directNeighbours) {
      const t = byRef.get(n)?.type
      if (t === 'commit' || t === 'meeting') evRefs.push(n)
    }
    // dedupe
    const uniqueRefs = [...new Set(evRefs)]

    const ev = uniqueRefs.map((ref, i) => {
      const row = byRef.get(ref)
      let label = 'ISSUE TRACKING'
      if (row?.type === 'pr') label = 'MERGED CODE'
      else if (row?.type === 'commit') label = 'CODE EVIDENCE'
      else if (row?.type === 'meeting') label = 'DISCUSSION'
      else if (row?.type === 'document') label = 'DOCUMENT'
      return {
        ref_id: ref,
        label,
        stance: 'supports' as const,
        excerpt: null,
        position: i,
      }
    })

    const caveats: string[] = []
    if (!hasDeployment) caveats.push('Deployment: not evidenced in these records, so not claimed.')

    const summary = T.verifiedResolution.summary
    const title = `${rec.ref_id} resolved`

    const hashInput = JSON.stringify({
      evidence: ev.map((e) => ({ ref_id: e.ref_id, stance: e.stance, excerpt: e.excerpt })),
      state: 'verified',
      summary,
    })

    findings.push({
      rule_id: 'verified_resolution',
      type: 'verified_resolution',
      state: 'verified',
      title,
      summary,
      recommended_action: 'No action required.',
      subject: '',
      fingerprint: `verified_resolution|${anchors.join(',')}|`,
      evidence_hash: cyrb53(hashInput),
      reasoning: [`${rec.ref_id} has terminal status and a merged PR.`],
      open_questions: [],
      caveats,
      evidence: ev,
    })
  }

  return findings
}