import { normaliseRef } from '@shared/engine/refs.ts'
import type { EvidenceState } from '@/types/database'
import type { GenerationInput, GeneratedDocument, ReviewedFinding } from './types'
import {
  STATE_TOKEN,
  blockedByRefs,
  computeSourceHash,
  dateRange,
  findingRefList,
  findingRefs,
  findingsByState,
  generatedDate,
  ownersOf,
  recordMap,
  recordRef,
  recordsIndexTable,
  section,
  shortSummary,
  sortedFindings,
  sortedRecords,
  stateDescription,
} from './shared'
import type { OutputRecord } from './types'

const STATE_LINES: Record<EvidenceState, string> = {
  verified: `- ${STATE_TOKEN.verified} — ${stateDescription('verified')}.`,
  partial: `- ${STATE_TOKEN.partial} — ${stateDescription('partial')}.`,
  conflicting: `- ${STATE_TOKEN.conflicting} — ${stateDescription('conflicting')}.`,
  unknown: `- ${STATE_TOKEN.unknown} — ${stateDescription('unknown')}.`,
}

function findingRefsWithout(finding: ReviewedFinding, target: string): string {
  const refs = findingRefs(finding).filter((ref) => ref !== target)

  if (refs.length === 0) {
    return `\`${target}\``
  }

  return refs.map((ref) => `\`${ref}\``).join(', ')
}

/** The record an agent should stop trusting for a conflicting finding. */
function distrustTarget(finding: ReviewedFinding, records: Map<string, OutputRecord>): string {
  const refs = findingRefs(finding)
  const documents = finding.evidence
    .filter((item) => item.stance === 'contradicts')
    .map((item) => normaliseRef(item.ref_id))
    .filter((ref) => records.get(ref)?.type === 'document')

  if (documents.length > 0) {
    return documents[0]
  }

  const contradicts = finding.evidence
    .filter((item) => item.stance === 'contradicts')
    .map((item) => normaliseRef(item.ref_id))

  if (contradicts.length > 0) {
    return contradicts[0]
  }

  return refs[0] ?? finding.id
}

function caveatLines(finding: ReviewedFinding): string[] {
  return finding.caveats
    .map((caveat) => caveat.trim())
    .filter((caveat) => caveat.length > 0)
    .map((caveat) => `  - ${caveat}`)
}

/**
 * A compact Markdown file a coding agent can load before touching the project.
 * Short machine-friendly lines, ref IDs in backticks, explicit trust levels.
 */
export function buildAgentContext(input: GenerationInput): GeneratedDocument {
  const records = sortedRecords(input.records)
  const byRef = recordMap(records)
  const findings = sortedFindings(input.reviewedFindings)

  const lines: string[] = [
    `# Project context: ${input.project.name}`,
    '',
    `Generated ${generatedDate(input)}. Based on ${records.length} records and ${findings.length} reviewed findings.`,
    '',
    'Generated from reviewed findings only. Draft until approved.',
    '',
    section('How to read this file', [
      STATE_LINES.verified,
      STATE_LINES.partial,
      STATE_LINES.conflicting,
      STATE_LINES.unknown,
    ]),
  ]

  // Verified -----------------------------------------------------------------
  const verified = findingsByState(findings, 'verified')
  const verifiedLines: string[] =
    verified.length > 0
      ? verified.flatMap((finding) => [
          `- ${findingRefList(finding)}: ${shortSummary(finding.effective_summary)}`,
          ...caveatLines(finding),
        ])
      : ['None']

  lines.push('', section('Verified (safe to rely on)', verifiedLines))

  // Do not trust ------------------------------------------------------------
  const conflicting = findingsByState(findings, 'conflicting')
  const distrustLines: string[] =
    conflicting.length > 0
      ? conflicting.flatMap((finding) => {
          const target = distrustTarget(finding, byRef)
          return [
            `- Do not rely on \`${target}\`: ${shortSummary(
              finding.effective_summary,
            )} Check ${findingRefsWithout(finding, target)} instead.`,
            ...caveatLines(finding),
          ]
        })
      : ['None']

  lines.push('', section('Do not trust (outdated or conflicting)', distrustLines))

  // In progress -------------------------------------------------------------
  const partial = findingsByState(findings, 'partial')
  const partialLines: string[] =
    partial.length > 0
      ? partial.flatMap((finding) => [
          `- ${findingRefList(finding)}: ${shortSummary(finding.effective_summary)}`,
          ...caveatLines(finding),
        ])
      : ['None']

  lines.push('', section('In progress (partially verified)', partialLines))

  // Unknown -----------------------------------------------------------------
  const unknown = findingsByState(findings, 'unknown')
  const unknownLines: string[] =
    unknown.length > 0
      ? unknown.map((finding) => {
          const owners = [
            ...new Set(
              findingRefs(finding)
                .map((ref) => byRef.get(ref)?.owner?.trim())
                .filter((owner): owner is string => Boolean(owner)),
            ),
          ]

          return `- ${findingRefList(finding)}: ${shortSummary(
            finding.effective_summary,
          )} Not established in the records. ${
            owners.length > 0 ? `Ask ${owners.join(', ')}.` : 'Ask a project owner.'
          }`
        })
      : ['None']

  lines.push('', section('Unknown (ask a human before acting)', unknownLines))

  // Decisions ---------------------------------------------------------------
  const acceptedDecided = input.decisions.filter(
    (decision) => decision.status === 'accepted' && decision.kind === 'decided',
  )
  const openDecisions = input.decisions.filter((decision) => decision.kind === 'open')
  const supersededDecisions = input.decisions.filter(
    (decision) => decision.status === 'superseded',
  )

  const safeLines: string[] =
    acceptedDecided.length > 0
      ? acceptedDecided.map(
          (decision) =>
            `- ${decision.title}${
              decision.sources.length > 0
                ? ` (${decision.sources.map((source) => `\`${source.refId}\``).join(', ')})`
                : ''
            }`,
        )
      : ['None']

  const askLines: string[] =
    openDecisions.length > 0
      ? openDecisions.map(
          (decision) =>
            `- ${decision.title}: Not decided in the records. Ask ${decision.owner ?? 'a project owner'}.`,
        )
      : ['None']

  const doNotUseLines: string[] =
    supersededDecisions.length > 0
      ? supersededDecisions.map(
          (decision) =>
            `- ${decision.title}: Do not use. Replaced by ${decision.supersededByTitle ?? 'another decision'}.`,
        )
      : ['None']

  lines.push(
    '',
    section('Decisions', [
      'Safe to rely on once reviewed:',
      ...safeLines,
      '',
      'Do not assume; ask a human:',
      ...askLines,
      '',
      'Do not use:',
      ...doNotUseLines,
    ]),
  )

  // Blocked work ------------------------------------------------------------
  const blocked = records.filter((record) => blockedByRefs(record).length > 0)
  const blockedLines: string[] =
    blocked.length > 0
      ? blocked.map(
          (record) =>
            `- \`${recordRef(record)}\` is blocked by ${blockedByRefs(record)
              .map((ref) => `\`${ref}\``)
              .join(', ')}: ${record.title}`,
        )
      : ['None']

  lines.push('', section('Blocked work', blockedLines))

  // Ownership ---------------------------------------------------------------
  const owners = ownersOf(records)
  const ownershipLines: string[] =
    owners.length > 0
      ? owners.map((entry) => {
          const owned = records.filter((record) => record.owner?.trim() === entry.owner)

          return `- ${entry.owner}: ${owned
            .map((record) => `\`${recordRef(record)}\``)
            .join(', ')}`
        })
      : ['None']

  lines.push('', section('Ownership', ownershipLines))

  // Records index -----------------------------------------------------------
  lines.push('', section('Records index', recordsIndexTable(records)))

  // Rules for agents --------------------------------------------------------
  lines.push(
    '',
    section('Rules for agents', [
      '- Do not assume deployment status. A merged change is not evidence of deployment.',
      '- Do not invent reasons for changes. If no record states a reason, say so.',
      '- When you cite a record, quote it; do not paraphrase it as fact.',
      '- Ask the listed owners when something is unknown.',
      '- Use this file as context, not as permission to change system state.',
      '- Treat findings marked outdated or conflicting as unverified until a human confirms them.',
    ]),
  )

  lines.push('', `Records ${records.length}. Date range ${dateRange(records)}.`)

  return {
    kind: 'agent_context',
    title: `Project context: ${input.project.name}`,
    markdown: `${lines.join('\n')}\n`,
    sourceHash: computeSourceHash(input),
    stats: {
      recordsUsed: records.length,
      findingsUsed: findings.length,
      accepted: findings.filter((finding) => finding.review_status === 'accepted').length,
      corrected: findings.filter((finding) => finding.review_status === 'corrected').length,
      pendingExcluded: input.pendingCount,
    },
    includedFindingIds: findings.map((finding) => finding.id).sort(),
  }
}

/** The records index keeps these columns stable for agents. */
export const AGENT_INDEX_COLUMNS = ['Ref', 'Type', 'Title', 'Status', 'Owner', 'Date']
