import type { RuleContext } from '../types.ts'
import type { EngineFinding } from '../types.ts'
import { T } from '../templates.ts'
import { cyrb53 } from '../hash.ts'
import { findRefs, normaliseRef } from '../refs.ts'

function collectRefs(rec: { title: string; body: string | null; metadata: Record<string, unknown> | null }): string[] {
  const refs = new Set<string>(findRefs(`${rec.title} ${rec.body ?? ''}`))
  const meta = rec.metadata && typeof rec.metadata === 'object' && !Array.isArray(rec.metadata) ? rec.metadata : {}
  for (const key of ['related', 'blocked_by']) {
    const v = (meta as Record<string, unknown>)[key]
    if (Array.isArray(v)) for (const x of v) if (typeof x === 'string') refs.add(normaliseRef(x))
    if (typeof v === 'string') for (const x of v.split(/[,;\s]+/)) if (x) refs.add(normaliseRef(x))
  }
  return [...refs]
}

export function ownerMismatch(ctx: RuleContext): EngineFinding[] {
  const findings: EngineFinding[] = []
  const { graph } = ctx
  const seen = new Set<string>()

  for (const [a, neighbours] of graph.adjacency) {
    for (const b of neighbours) {
      if (a >= b) continue // avoid duplicate undirected edges
      const ra = ctx.byRef.get(a)
      const rb = ctx.byRef.get(b)
      if (!ra || !rb) continue
      if (ra.type !== 'issue' || rb.type !== 'task') {
        if (!(ra.type === 'task' && rb.type === 'issue')) continue
      }
      const issue = ra.type === 'issue' ? ra : rb
      const task = ra.type === 'task' ? ra : rb
      const issueRef = ra.type === 'issue' ? a : b
      const taskRef = ra.type === 'task' ? a : b

      // An ownership edge counts if EITHER record references the other (one-directional links count).
      const issueRefs = collectRefs(issue)
      const taskRefs = collectRefs(task)
      if (!issueRefs.includes(taskRef) && !taskRefs.includes(issueRef)) continue

      const o1 = issue.owner?.trim()
      const o2 = task.owner?.trim()
      if (!o1 || !o2) continue
      if (o1.toLowerCase() === o2.toLowerCase()) continue

      const anchors = [issueRef, taskRef].sort()
      const key = anchors.join(',')
      if (seen.has(key)) continue
      seen.add(key)

      const state = 'conflicting'
      const summary = T.ownerMismatch.summary
      const recommended = T.ownerMismatch.recommendedAction(o1, o2)
      const title = `Owner mismatch between ${issueRef} and ${taskRef}`

      const ev = [
        {
          ref_id: issueRef,
          label: 'ISSUE TRACKING',
          stance: 'contradicts' as const,
          excerpt: `Owner: ${o1}`,
          position: 0,
        },
        {
          ref_id: taskRef,
          label: 'TASK TRACKING',
          stance: 'contradicts' as const,
          excerpt: `Owner: ${o2}`,
          position: 1,
        },
      ]

      const fingerprint = `owner_mismatch|${anchors.join(',')}|`
      const hashInput = JSON.stringify({
        evidence: ev.map((e) => ({ ref_id: e.ref_id, stance: e.stance, excerpt: e.excerpt })),
        state,
        summary,
      })

      findings.push({
        rule_id: 'owner_mismatch',
        type: 'owner_mismatch',
        state,
        title,
        summary,
        recommended_action: recommended,
        subject: '',
        fingerprint,
        evidence_hash: cyrb53(hashInput),
        reasoning: [`Owners differ: ${o1} vs ${o2}.`, 'Sources disagree about who owns this work.'],
        open_questions: [],
        caveats: [],
        evidence: ev,
      })
    }
  }

  return findings
}