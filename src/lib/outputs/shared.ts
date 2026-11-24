import { cyrb53 } from '@shared/engine/hash.ts'
import { normaliseRef } from '@shared/engine/refs.ts'
import { DEPLOYMENT_MARKERS, TERMINAL_STATUSES, normaliseStatus } from '@shared/engine/config.ts'
import { evidenceStates } from '@/lib/evidence'
import type { DocKind, EvidenceState, Json, RecordType } from '@/types/database'
import type {
  GenerationInput,
  OutputEvidence,
  OutputRecord,
  ReviewedFinding,
} from './types'

/** Severity order for finding lists: most serious first. */
export const FINDING_STATE_ORDER: EvidenceState[] = [
  'conflicting',
  'unknown',
  'partial',
  'verified',
]

export const RECORD_TYPE_ORDER: RecordType[] = [
  'document',
  'meeting',
  'issue',
  'task',
  'pr',
  'commit',
]

export const RECORD_TYPE_LABEL: Record<RecordType, string> = {
  document: 'document',
  meeting: 'meeting',
  issue: 'issue',
  task: 'task',
  pr: 'pull request',
  commit: 'commit',
}

export const RECORD_TYPE_PLURAL: Record<RecordType, string> = {
  document: 'documents',
  meeting: 'meetings',
  issue: 'issues',
  task: 'tasks',
  pr: 'pull requests',
  commit: 'commits',
}

export const STATE_TOKEN: Record<EvidenceState, string> = {
  verified: '[VERIFIED]',
  partial: '[PARTIAL]',
  conflicting: '[CONFLICTING]',
  unknown: '[UNKNOWN]',
}

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

/** Deterministic date text (no locale): 15 Jan 2026. */
export function formatOutputDate(value: string | null | undefined): string {
  if (!value) {
    return 'No date'
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)

  if (!match) {
    return 'No date'
  }

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const name = MONTHS[month - 1]

  if (!name || day < 1 || day > 31) {
    return 'No date'
  }

  return `${day} ${name} ${year}`
}

export function generatedDate(input: GenerationInput): string {
  return formatOutputDate(input.generatedAt)
}

export function stateDescription(state: EvidenceState): string {
  return evidenceStates[state].description
}

export function recordRef(record: OutputRecord): string {
  return normaliseRef(record.ref_id)
}

/** Deterministic JSON so a metadata key order change cannot change the hash. */
export function stableStringify(value: unknown): string {
  if (value === null || value === undefined) {
    return 'null'
  }

  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return JSON.stringify(value)
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`
  }

  if (typeof value === 'object') {
    const record = value as Record<string, unknown>
    const keys = Object.keys(record).sort()
    return `{${keys
      .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
      .join(',')}}`
  }

  return JSON.stringify(String(value))
}

function metadataOf(record: OutputRecord): Json {
  return record.metadata ?? null
}

/** Content hash for one record, part of the staleness key. */
export function recordContentHash(record: OutputRecord): string {
  return cyrb53(
    stableStringify([
      recordRef(record),
      record.type,
      record.title,
      record.body,
      record.status,
      record.owner,
      record.occurred_at,
      metadataOf(record),
    ]),
  )
}

/** The finding fields that feed the staleness key. */
export interface SourceHashFinding {
  id: string
  effective_state: EvidenceState
  effective_summary: string | null
  evidence_hash: string | null
  review_status: string
}

/** The decision fields that feed the staleness key. */
export interface SourceHashDecision {
  id: string
  title: string
  status: string
  rationale: string | null
  evidenceHash: string | null
}

/** The minimal slice of a generation input the hash depends on. */
export interface SourceHashParts {
  findings: SourceHashFinding[]
  records: OutputRecord[]
  decisions: SourceHashDecision[]
}

/**
 * cyrb53 of the included findings (id, effective state, effective summary,
 * evidence hash, review status) and the records used (ref and content hash).
 * Stable sorting means identical input produces an identical key.
 */
export function computeSourceHashParts(parts: SourceHashParts): string {
  const findings = [...parts.findings]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((finding) =>
      [
        finding.id,
        finding.effective_state,
        finding.effective_summary ?? '',
        finding.evidence_hash ?? '',
        finding.review_status,
      ].join('|'),
    )
    .join(';')

  const records = [...parts.records]
    .map((record) => `${recordRef(record)}:${recordContentHash(record)}`)
    .sort()
    .join(';')

  const decisions = [...parts.decisions]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((decision) => [decision.id, decision.title, decision.status, decision.rationale ?? '', decision.evidenceHash ?? ''].join('|'))
    .join(';')

  return cyrb53(`findings::${findings}::records::${records}::decisions::${decisions}`)
}

/**
 * The one staleness rule. A document is out of date only when both hashes are
 * known and differ; an uncomputable hash shows nothing rather than guessing.
 */
export function isDocumentStale(
  sourceHash: string | null | undefined,
  currentHash: string | null,
): boolean | null {
  if (!sourceHash || !currentHash) {
    return null
  }

  return sourceHash !== currentHash
}

/** Staleness for the latest non-superseded version of every output kind. */
export function staleByKindFromLatest(
  latest: Array<{ kind: DocKind; source_hash: string | null }>,
  currentHash: string | null,
): Record<DocKind, boolean | null> {
  const byKind = new Map(latest.map((document) => [document.kind, document]))

  return {
    handover: isDocumentStale(byKind.get('handover')?.source_hash, currentHash),
    feature_doc: isDocumentStale(byKind.get('feature_doc')?.source_hash, currentHash),
    agent_context: isDocumentStale(byKind.get('agent_context')?.source_hash, currentHash),
  }
}

export function computeSourceHash(input: GenerationInput): string {
  return computeSourceHashParts({
    findings: input.reviewedFindings,
    records: input.records,
    decisions: input.decisions,
  })
}

export function sortedRecords(records: OutputRecord[]): OutputRecord[] {
  return [...records].sort((a, b) => recordRef(a).localeCompare(recordRef(b)))
}

export function recordMap(records: OutputRecord[]): Map<string, OutputRecord> {
  return new Map(records.map((record) => [recordRef(record), record]))
}

export function recordRefs(records: OutputRecord[]): string {
  return records.map((record) => `\`${recordRef(record)}\``).join(', ')
}

export function findingRefs(finding: ReviewedFinding): string[] {
  return [...new Set(finding.evidence.map((item) => normaliseRef(item.ref_id)))]
}

export function findingRefList(finding: ReviewedFinding): string {
  return findingRefs(finding)
    .map((ref) => `\`${ref}\``)
    .join(', ')
}

export function sortedFindings(findings: ReviewedFinding[]): ReviewedFinding[] {
  return [...findings].sort((a, b) => {
    const indexA = FINDING_STATE_ORDER.indexOf(a.effective_state)
    const indexB = FINDING_STATE_ORDER.indexOf(b.effective_state)
    if (indexA !== indexB) {
      return indexA - indexB
    }
    return a.id.localeCompare(b.id)
  })
}

export function findingsByState(
  findings: ReviewedFinding[],
  state: EvidenceState,
): ReviewedFinding[] {
  return sortedFindings(findings.filter((finding) => finding.effective_state === state))
}

export function dateOf(record: OutputRecord): string | null {
  return record.occurred_at ? record.occurred_at.slice(0, 10) : null
}

function byRef(a: OutputRecord, b: OutputRecord): number {
  return recordRef(a).localeCompare(recordRef(b))
}

/** Earliest date first, undated last, then ref. */
export function byDateThenRef(a: OutputRecord, b: OutputRecord): number {
  const da = dateOf(a)
  const db = dateOf(b)

  if (da && db && da !== db) {
    return da.localeCompare(db)
  }

  if (da && !db) {
    return -1
  }

  if (!da && db) {
    return 1
  }

  return byRef(a, b)
}

export function dateRange(records: OutputRecord[]): string {
  const dates = records
    .map(dateOf)
    .filter((value): value is string => value !== null)
    .sort()

  if (dates.length === 0) {
    return 'No dates recorded'
  }

  const first = formatOutputDate(dates[0])
  const last = formatOutputDate(dates[dates.length - 1])

  return first === last ? first : `${first} to ${last}`
}

export function ownersOf(records: OutputRecord[]): Array<{ owner: string; count: number }> {
  const counts = new Map<string, number>()

  for (const record of records) {
    const owner = record.owner?.trim()

    if (!owner) {
      continue
    }

    counts.set(owner, (counts.get(owner) ?? 0) + 1)
  }

  return [...counts.entries()]
    .map(([owner, count]) => ({ owner, count }))
    .sort((a, b) => b.count - a.count || a.owner.localeCompare(b.owner))
}

export function typeCounts(records: OutputRecord[]): Array<{ type: RecordType; count: number }> {
  return RECORD_TYPE_ORDER.map((type) => ({
    type,
    count: records.filter((record) => record.type === type).length,
  })).filter((entry) => entry.count > 0)
}

export function typeCountLine(records: OutputRecord[]): string {
  const counts = typeCounts(records)

  if (counts.length === 0) {
    return 'No records'
  }

  return counts
    .map((entry) => `${RECORD_TYPE_PLURAL[entry.type]} ${entry.count}`)
    .join(', ')
}

/** Record text, lowercased, used for the engine's deployment-marker check. */
export function recordText(record: OutputRecord): string {
  return `${record.title} ${record.body ?? ''}`.toLowerCase()
}

export function containsDeploymentClaim(record: OutputRecord): boolean {
  const text = recordText(record)
  return DEPLOYMENT_MARKERS.some((marker) => text.includes(marker))
}

export function isTerminalStatus(status: string | null): boolean {
  return TERMINAL_STATUSES.includes(normaliseStatus(status))
}

export function isOpenWork(record: OutputRecord): boolean {
  if (record.type !== 'issue' && record.type !== 'task' && record.type !== 'pr') {
    return false
  }

  return !isTerminalStatus(record.status)
}

export function blockedByRefs(record: OutputRecord): string[] {
  const metadata = record.metadata

  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
    return []
  }

  const value = (metadata as Record<string, Json | undefined>).blocked_by

  if (typeof value === 'string') {
    return value
      .split(/[,;\s]+/)
      .map((ref) => normaliseRef(ref))
      .filter((ref) => ref.length > 0)
  }

  if (Array.isArray(value)) {
    return value
      .filter((ref): ref is string => typeof ref === 'string')
      .map((ref) => normaliseRef(ref))
      .filter((ref) => ref.length > 0)
  }

  return []
}

export function statusText(record: OutputRecord): string {
  return record.status?.trim() ? record.status.trim() : 'no status'
}

export function ownerText(record: OutputRecord): string {
  return record.owner?.trim() ? record.owner.trim() : 'unowned'
}

export function shortSummary(value: string | null, max = 220): string {
  const text = (value ?? '').replace(/\s+/g, ' ').trim()

  if (!text) {
    return 'Not established in the records'
  }

  if (text.length <= max) {
    return text
  }

  const cut = text.slice(0, max)
  const sentence = cut.lastIndexOf('. ')

  if (sentence > 80) {
    return cut.slice(0, sentence + 1)
  }

  return `${cut.trimEnd()}…`
}

/** Bullets, or "None" so the structure never collapses. */
export function bulletsOrNone(lines: string[]): string[] {
  return lines.length > 0 ? lines : ['None']
}

export function section(title: string, lines: string[]): string {
  return `## ${title}\n\n${lines.join('\n')}`
}

export function evidenceEntry(
  evidence: OutputEvidence,
  record: OutputRecord,
): string {
  const ref = recordRef(record)
  const phrase = `\`${ref}\` (${RECORD_TYPE_LABEL[record.type]}, ${formatOutputDate(
    record.occurred_at,
  )}) ${evidence.stance}`
  const excerpt = evidence.excerpt?.trim()

  if (!excerpt) {
    return `- ${phrase}`
  }

  const quoted = excerpt
    .split(/\r?\n/)
    .map((line) => `> ${line}`)
    .join('\n')

  return `- ${phrase}\n  ${quoted.replace(/\n/g, '\n  ')}`
}

export function evidenceLines(
  finding: ReviewedFinding,
  records: Map<string, OutputRecord>,
): string[] {
  return finding.evidence.map((item) => {
    const ref = normaliseRef(item.ref_id)
    const record = records.get(ref)

    if (!record) {
      return `- \`${ref}\` (not in these records) ${item.stance}`
    }

    return evidenceEntry({ ...item, ref_id: ref }, record)
  })
}

export function ownersToAsk(
  finding: ReviewedFinding,
  records: Map<string, OutputRecord>,
): string {
  const owners = [
    ...new Set(
      findingRefs(finding)
        .map((ref) => records.get(ref)?.owner?.trim())
        .filter((owner): owner is string => Boolean(owner)),
    ),
  ]

  if (owners.length === 0) {
    return 'Ask a project owner.'
  }

  return `Ask ${owners.join(', ')}.`
}

/** A stable, human-readable finding item used by every template. */
export function findingItemLines(
  finding: ReviewedFinding,
  records: Map<string, OutputRecord>,
): string[] {
  const stateMeta = evidenceStates[finding.effective_state]
  const lines: string[] = [
    `### ${STATE_TOKEN[finding.effective_state]} ${finding.title}`,
    '',
    `_${stateMeta.label}: ${stateMeta.description}._`,
    '',
    finding.effective_summary?.trim() || 'Not established in the records',
    '',
    'Evidence trail:',
    ...evidenceLines(finding, records),
  ]

  const refs = findingRefList(finding)

  for (const caveat of finding.caveats) {
    const text = caveat.trim()

    if (text) {
      lines.push(`- Caveat (${refs}): ${text}`)
    }
  }

  if (finding.recommended_action?.trim()) {
    lines.push(`- Recommended action (${refs}): ${finding.recommended_action.trim()}`)
  }

  if (finding.review_note?.trim()) {
    lines.push(`- Review note (${finding.review_status}, ${refs}): ${finding.review_note.trim()}`)
  }

  return lines
}

export function recordsIndexTable(records: OutputRecord[]): string[] {
  if (records.length === 0) {
    return ['None']
  }

  const rows = sortedRecords(records).map(
    (record) =>
      `| \`${recordRef(record)}\` | ${RECORD_TYPE_LABEL[record.type]} | ${record.title} | ${statusText(
        record,
      )} | ${ownerText(record)} | ${formatOutputDate(record.occurred_at)} |`,
  )

  return [
    '| Ref | Type | Title | Status | Owner | Date |',
    '| --- | --- | --- | --- | --- | --- |',
    ...rows,
  ]
}

/** Safe file name for a generated document, used by the download button. */
export function outputFilename(
  kind: 'handover' | 'feature_doc' | 'agent_context',
  title: string,
  version: number,
): string {
  if (kind === 'agent_context') {
    return 'PROJECT_CONTEXT.md'
  }

  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)

  return `${slug || 'document'}-v${version}.md`
}

export function firstLine(lines: string[]): string {
  return lines[0] ?? ''
}
