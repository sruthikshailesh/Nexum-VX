import { TERMINAL_STATUSES, DEPLOYMENT_MARKERS } from '../config.ts'
import { normaliseStatus } from '../config.ts'
import type { Claim, ClaimState } from './types.ts'
import type { EngineRecord } from '../types.ts'
import type { EvidenceRow } from './types.ts'

function isImplementation(record: EngineRecord | undefined): boolean {
  if (!record) return false
  if (record.type === 'commit') return true
  if (record.type === 'pr') {
    const s = normaliseStatus(record.status)
    return s === 'merged' || TERMINAL_STATUSES.includes(s)
  }
  if (record.type === 'issue' || record.type === 'task') {
    return TERMINAL_STATUSES.includes(normaliseStatus(record.status))
  }
  return false
}

function hasDeploymentMarker(text: string): boolean {
  const lower = text.toLowerCase()
  return DEPLOYMENT_MARKERS.some((m) => lower.includes(m))
}

export function computeClaimState(
  claim: Claim,
  sourceRecord: EngineRecord,
  evidence: EvidenceRow[],
  recordsByRef: Map<string, EngineRecord>,
): { state: ClaimState; reasoning: string[]; caveats: string[] } {
  const caveats: string[] = []
  const reasoning: string[] = []
  const sourceRef = claim.source_ref ?? sourceRecord.ref_id
  const sourceDate = sourceRecord.occurred_at

  // contradictions
  const contradictions = evidence.filter((e) => e.stance === 'contradicts')
  let hasLaterContradiction = false
  for (const c of contradictions) {
    const rec = c.ref_id ? recordsByRef.get(c.ref_id) : undefined
    const cDate = rec?.occurred_at ?? null
    if (!sourceDate || !cDate) {
      hasLaterContradiction = true
      if (!caveats.includes('Dates unavailable, ordering not confirmed')) {
        caveats.push('Dates unavailable, ordering not confirmed')
      }
    } else if (cDate > sourceDate) {
      hasLaterContradiction = true
    }
  }

  if (hasLaterContradiction) {
    reasoning.push('A later record contradicts this claim.')
    return { state: 'conflicting', reasoning, caveats }
  }

  const supports = evidence.filter((e) => e.stance === 'supports')
  const otherSupports = supports.filter((e) => e.ref_id !== sourceRef)

  // deployment gate
  const mentionsDeployment = /deploy|release|production/i.test(`${claim.statement} ${claim.excerpt}`)
  let deploymentOk = true
  if (mentionsDeployment) {
    const supportingRecords = otherSupports
      .map((e) => (e.ref_id ? recordsByRef.get(e.ref_id) : undefined))
      .filter((r): r is EngineRecord => Boolean(r))
    const anyMarker = supportingRecords.some((r) => hasDeploymentMarker(`${r.title} ${r.body ?? ''}`))
    if (!anyMarker) {
      deploymentOk = false
      const caveat = 'Deployment: not evidenced in these records, so not claimed.'
      if (!caveats.includes(caveat)) caveats.push(caveat)
    }
  }

  const assertionCapsVerified = claim.assertion !== 'plans' && claim.assertion !== 'undecided'

  const hasImplSupport = otherSupports.some((e) => {
    const rec = e.ref_id ? recordsByRef.get(e.ref_id) : undefined
    return isImplementation(rec)
  })

  const hasOtherSupport = otherSupports.length > 0

  if (hasOtherSupport && hasImplSupport && assertionCapsVerified && deploymentOk) {
    reasoning.push('Supported by an implementation record and at least one other record.')
    return { state: 'verified', reasoning, caveats }
  }

  if (hasOtherSupport) {
    reasoning.push('Supporting evidence exists but verification criteria are not met.')
    if (assertionCapsVerified === false) {
      reasoning.push('Assertion type prevents verification.')
    }
    return { state: 'partial', reasoning, caveats }
  }

  reasoning.push('No evidence beyond the source record. Absence is not proof.')
  return { state: 'unknown', reasoning, caveats }
}