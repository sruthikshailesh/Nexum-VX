import type { RuleContext } from '../types.ts'
import type { EngineFinding } from '../types.ts'
import { WIP_MARKERS, TERMINAL_STATUSES } from '../config.ts'
import { normaliseStatus } from '../config.ts'
import { cyrb53 } from '../hash.ts'

function isWip(text: string): boolean {
  const lower = text.toLowerCase()
  return WIP_MARKERS.some((m) => lower.includes(m))
}

function isMergedStatus(status: string | null): boolean {
  const n = normaliseStatus(status)
  return n === 'merged' || TERMINAL_STATUSES.includes(n)
}

export function incompleteWork(ctx: RuleContext): EngineFinding[] {
  const findings: EngineFinding[] = []
  const { records, byRef, graph } = ctx
  const seen = new Set<string>()

  for (const rec of records) {
    if (!rec.ref_id) continue
    if (rec.type !== 'issue' && rec.type !== 'task') continue

    // linked PRs via graph edges
    const linkedPrs = Array.from((graph.adjacency.get(rec.ref_id) ?? new Set()) as Set<string>).filter(
      (r) => byRef.get(r)?.type === 'pr',
    )
    // Actually need all PRs in same component? Spec: linked PR (graph edge). Use direct neighbours only.
    const prRefs = [...new Set(linkedPrs)]
    if (prRefs.length === 0) continue

    // case: issue/task terminal but a linked PR not merged
    const issueTerminal = TERMINAL_STATUSES.includes(normaliseStatus(rec.status))
    const unmergedPrs = prRefs.filter((p) => !isMergedStatus(byRef.get(p)?.status ?? null))
    if (issueTerminal && unmergedPrs.length > 0) {
      const anchors = [rec.ref_id, ...prRefs].sort()
      const key = `iw:conflict:${anchors.join(',')}`
      if (!seen.has(key)) {
        seen.add(key)
        findings.push(make('conflicting', anchors, rec, prRefs, `marked ${normaliseStatus(rec.status)} but ${unmergedPrs[0]} is not merged`))
      }
      continue
    }

    // case: all linked PRs merged but issue/task still open
    const allMerged = prRefs.every((p) => isMergedStatus(byRef.get(p)?.status ?? null))
    if (!issueTerminal && allMerged && prRefs.length > 0) {
      const anchors = [rec.ref_id, ...prRefs].sort()
      const key = `iw:partialmerged:${anchors.join(',')}`
      if (!seen.has(key)) {
        seen.add(key)
        findings.push(make('partial', anchors, rec, prRefs, `code merged, ${rec.ref_id} still open`))
      }
      continue
    }

    // case: issue/task not terminal and a linked PR is open or WIP or not merged
    if (!issueTerminal) {
      const hasOpenOrWip = prRefs.some((p) => {
        const pr = byRef.get(p)
        if (!pr) return false
        if (!isMergedStatus(pr.status)) return true
        const text = `${pr.title} ${pr.body ?? ''}`
        return isWip(text) || isWip(pr.status ?? '')
      })
      if (hasOpenOrWip) {
        const anchors = [rec.ref_id, ...prRefs].sort()
        const key = `iw:partial:${anchors.join(',')}`
        if (!seen.has(key)) {
          seen.add(key)
          findings.push(make('partial', anchors, rec, prRefs, `Is the work in ${rec.title} complete?`))
        }
      }
    }
  }

  return findings
}

function make(
  state: string,
  anchors: string[],
  rec: { ref_id: string; title: string; status: string | null },
  prRefs: string[],
  marker: string,
): EngineFinding {
  const openQuestions =
    state === 'partial' && marker.startsWith('Is the work')
      ? [`Is the work in ${rec.title} complete?`]
      : []
  const caveats =
    state === 'partial' && marker.startsWith('Is the work')
      ? ['Known facts only. Nothing here confirms the work is complete.']
      : []

  const summary =
    state === 'conflicting'
      ? `marked ${normaliseStatus(rec.status)} but ${prRefs[0]} is not merged`
      : marker.startsWith('code merged')
        ? `code merged, ${rec.ref_id} still open`
        : `Incomplete work: ${rec.ref_id}`

  // Use spec open question exact
  const oq = state === 'partial' && !marker.startsWith('code merged') ? [`Is the work in ${rec.title} complete?`] : openQuestions

  const title =
    state === 'partial' && !marker.startsWith('code merged')
      ? `${rec.ref_id}: incomplete work`
      : state === 'conflicting'
        ? `${rec.ref_id} marked done but PR not merged`
        : `${rec.ref_id}: code merged, issue still open`

  const ev = anchors.map((ref, i) => ({
    ref_id: ref,
    label: i === 0 ? 'ISSUE TRACKING' : 'OPEN CODE CHANGE',
    stance: 'mentions' as const,
    excerpt: null,
    position: i,
  }))

  const hashInput = JSON.stringify({ evidence: ev.map((e) => ({ ref_id: e.ref_id, stance: e.stance, excerpt: e.excerpt })), state, summary })
  const fingerprint = `incomplete_work|${anchors.join(',')}|`

  return {
    rule_id: 'incomplete_work',
    type: 'incomplete_work',
    state,
    title,
    summary: marker.startsWith('Is the work') ? `Incomplete work: ${rec.ref_id}` : marker,
    recommended_action: 'Confirm whether the work is complete and update the issue/PR.',
    subject: '',
    fingerprint,
    evidence_hash: cyrb53(hashInput),
    reasoning: [marker],
    open_questions: oq,
    caveats,
    evidence: ev,
  }
}