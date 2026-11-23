import type { RuleContext } from '../types.ts'
import type { EngineFinding } from '../types.ts'
import { normaliseStatus, TERMINAL_STATUSES } from '../config.ts'
import { normaliseRef } from '../refs.ts'
import { T } from '../templates.ts'
import { cyrb53 } from '../hash.ts'

function readBlockedBy(meta: Record<string, unknown> | null): string[] {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return []
  const v = meta.blocked_by
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === 'string').map((x) => x.trim())
  if (typeof v === 'string') return v.split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean)
  return []
}

export function blockedDependency(ctx: RuleContext): EngineFinding[] {
  const findings: EngineFinding[] = []
  const { records, byRef } = ctx
  const seen = new Set<string>()

  const isBlockedStatus = (status: string | null) =>
    normaliseStatus(status).includes('blocked')

  // per blocked record / blocker
  for (const rec of records) {
    if (!rec.ref_id) continue
    if (rec.type !== 'issue' && rec.type !== 'task') continue
    const blockers = new Set<string>()
    for (const b of readBlockedBy(rec.metadata)) blockers.add(b)
    if (isBlockedStatus(rec.status)) {
      // no explicit blocker ref? still maybe none; skip if no blockers
    }
    // If status blocked but no blocked_by, nothing to do
    for (const raw of blockers) {
      const normalised = normaliseRef(raw)
      const anchors = [rec.ref_id, normalised].sort()
      const key = anchors.join(',')
      if (seen.has(`pair:${key}`)) continue

      const blocker = byRef.get(normalised)
      if (!blocker) {
        seen.add(`pair:${key}`)
        findings.push(makeFinding('unknown', anchors, rec.ref_id, normalised, `${rec.ref_id} is blocked by ${normalised}, which has no record.`, T.blockedDependency.unknown(rec.ref_id, normalised), openQ(normalised)))
        continue
      }
      const blockerStatus = normaliseStatus(blocker.status)
      const terminal = TERMINAL_STATUSES.includes(blockerStatus)
      if (!terminal) {
        seen.add(`pair:${key}`)
        findings.push(makeFinding('partial', anchors, rec.ref_id, normalised, `${rec.ref_id} is blocked by ${normalised} (${blocker.status ?? ''}).`, T.blockedDependency.partial(rec.ref_id, normalised, blocker.status ?? 'open'), `When will ${normalised} be done?`))
        continue
      }
      // blocker terminal but blocked record still blocked
      // only conflicting if blocked record still shows blocked
      if (isBlockedStatus(rec.status)) {
          seen.add(`pair:${key}`)
          findings.push(makeFinding('conflicting', anchors, rec.ref_id, normalised, `${normalised} is ${blocker.status} but ${rec.ref_id} still shows as blocked.`, T.blockedDependency.conflicting(normalised, blocker.status ?? '', rec.ref_id), ''))
        }
      }
  }

  // status blocked without blockers: no finding (needs blocker ref)

  // cycle detection via blocked_by directed graph
  const adj = new Map<string, Set<string>>()
  for (const rec of records) {
    if (!rec.ref_id) continue
    adj.set(rec.ref_id, new Set())
  }
  for (const rec of records) {
    if (!rec.ref_id) continue
    for (const raw of readBlockedBy(rec.metadata)) {
      const b = normaliseRef(raw)
      if (adj.has(b)) adj.get(rec.ref_id)!.add(b)
    }
  }

  // Tarjan SCC
  let index = 0
  const indices = new Map<string, number>()
  const lowlink = new Map<string, number>()
  const onStack = new Set<string>()
  const stack: string[] = []
  const sccs: string[][] = []

  function strongConnect(v: string) {
    indices.set(v, index)
    lowlink.set(v, index)
    index++
    stack.push(v)
    onStack.add(v)
    for (const w of adj.get(v) ?? []) {
      if (!indices.has(w)) {
        strongConnect(w)
        lowlink.set(v, Math.min(lowlink.get(v)!, lowlink.get(w)!))
      } else if (onStack.has(w)) {
        lowlink.set(v, Math.min(lowlink.get(v)!, indices.get(w)!))
      }
    }
    if (lowlink.get(v) === indices.get(v)) {
      const comp: string[] = []
      let w: string
      do {
        w = stack.pop() as string
        onStack.delete(w)
        comp.push(w)
      } while (w !== v)
      sccs.push(comp)
    }
  }

  for (const v of adj.keys()) {
    if (!indices.has(v)) strongConnect(v)
  }

  for (const comp of sccs) {
    if (comp.length <= 1) {
      // self-loop?
      const v = comp[0]
      if (adj.get(v)?.has(v)) {
        // self cycle
        const anchors = [v].sort()
        const key = `cycle:${anchors.join(',')}`
        if (seen.has(key)) continue
        seen.add(key)
        findings.push(makeFinding('conflicting', anchors, v, v, T.blockedDependency.cycle(anchors), T.blockedDependency.cycle(anchors), ''))
      }
      continue
    }
    const anchors = [...comp].sort()
    const key = `cycle:${anchors.join(',')}`
    if (seen.has(key)) continue
    seen.add(key)
    findings.push(makeFinding('conflicting', anchors, comp[0], comp[1], T.blockedDependency.cycle(anchors), T.blockedDependency.cycle(anchors), ''))
  }

  return findings
}

function openQ(b: string): string {
  return `When will ${b} be done?`
}

function makeFinding(
  state: string,
  anchors: string[],
  blocked: string,
  blocker: string,
  _summaryText: string,
  titleOrSummary: string,
  openQuestion: string,
): EngineFinding {
  const summary = state === 'unknown'
    ? `${blocked} is blocked by ${blocker}, which has no record.`
    : state === 'partial'
      ? `${blocked} is blocked by ${blocker}.`
      : state === 'conflicting' && openQuestion === ''
        ? `Blocked dependency cycle: ${anchors.join(', ')}.`
        : `${blocker} is done but ${blocked} still shows as blocked.`
  // We'll override summary below per case by passing through titleOrSummary? Use title as summary? 
  const fingerprint = `blocked_dependency|${anchors.join(',')}|`
  const ev = anchors.map((ref, i) => ({
    ref_id: ref,
    label: i === 0 ? 'ISSUE TRACKING' : 'ISSUE TRACKING',
    stance: 'contradicts' as const,
    excerpt: null,
    position: i,
  }))
  const hashInput = JSON.stringify({ evidence: ev.map((e) => ({ ref_id: e.ref_id, stance: e.stance, excerpt: e.excerpt })), state, summary })
  return {
    rule_id: 'blocked_dependency',
    type: 'blocked_dependency',
    state,
    title: titleOrSummary.includes('?') ? titleOrSummary : `${blocked} blocked dependency`,
    summary: titleOrSummary,
    recommended_action: 'Resolve the blocker or update the blocked record.',
    subject: '',
    fingerprint,
    evidence_hash: cyrb53(hashInput),
    reasoning: [titleOrSummary],
    open_questions: openQuestion ? [openQuestion] : [],
    caveats: [],
    evidence: ev,
  }
}