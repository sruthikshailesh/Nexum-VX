import type { EngineRecord, EngineResult, EngineFinding, RuleContext } from './types.ts'
import { buildGraph } from './graph.ts'
import { normaliseStatus } from './config.ts'
import { outdatedDoc } from './rules/outdatedDoc.ts'
import { ownerMismatch } from './rules/ownerMismatch.ts'
import { blockedDependency } from './rules/blockedDependency.ts'
import { missingRationale } from './rules/missingRationale.ts'
import { incompleteWork } from './rules/incompleteWork.ts'
import { verifiedResolution } from './rules/verifiedResolution.ts'
import { STATE_PRIORITY } from './types.ts'

export const RULES_VERSION = '1.0.0'

export function runRules(records: EngineRecord[]): EngineResult {
  const byRef = new Map<string, EngineRecord>()
  for (const r of records) {
    if (r.ref_id) byRef.set(r.ref_id, r)
  }

  const graph = buildGraph(records as unknown as Parameters<typeof buildGraph>[0])
  const warnings: string[] = [...graph.warnings]

  const ctx: RuleContext = {
    records,
    byRef,
    graph,
    warnings,
    normaliseStatus,
  }

  const perRule: Record<string, number> = {}
  let findings: EngineFinding[] = []

  const run = (name: string, fn: (c: RuleContext) => EngineFinding[]) => {
    const res = fn(ctx)
    perRule[name] = res.length
    findings = findings.concat(res)
  }

  run('outdated_doc', outdatedDoc)
  run('owner_mismatch', ownerMismatch)
  run('blocked_dependency', blockedDependency)
  run('missing_rationale', missingRationale)
  run('incomplete_work', incompleteWork)
  run('verified_resolution', verifiedResolution)

  // Remove verified findings whose anchors overlap a conflicting finding
  const conflictingAnchorSets = findings
    .filter((f) => f.state === 'conflicting')
    .map((f) => new Set(f.fingerprint.split('|')[1].split(',')))
  findings = findings.filter((f) => {
    if (f.rule_id !== 'verified_resolution') return true
    const anchors = new Set(f.fingerprint.split('|')[1].split(','))
    return !conflictingAnchorSets.some((s) => [...anchors].some((a) => s.has(a)))
  })

  // sort
  findings.sort((a, b) => {
    const pa = STATE_PRIORITY[a.state] ?? 9
    const pb = STATE_PRIORITY[b.state] ?? 9
    if (pa !== pb) return pa - pb
    return a.fingerprint.localeCompare(b.fingerprint)
  })

  return {
    findings,
    warnings,
    stats: { records: records.length, edges: graph.edges, perRule },
  }
}