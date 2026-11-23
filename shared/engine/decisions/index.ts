import {
  DEPLOYMENT_MARKERS,
  GENERIC_TOKENS,
  TERMINAL_STATUSES,
  normaliseStatus,
} from '../config.ts'
import { buildGraph, type Graph } from '../graph.ts'
import { cyrb53 } from '../hash.ts'
import { normaliseRef } from '../refs.ts'
import { splitSentences, tokenise } from '../text.ts'
import {
  DEPLOYMENT_CAVEAT,
  HYPOTHETICAL_MARKERS,
  OPEN_MARKERS,
  SCANNED_RECORD_TYPES,
  STOPWORDS,
  STRONG_MARKERS,
  WEAK_MARKERS,
} from './config.ts'

export type DecisionKind = 'decided' | 'open'
export type DecisionStrength = 'strong' | 'weak'
export type ImplementationStatus = 'code_recorded' | 'in_progress' | 'none'

export interface DecisionRecord {
  ref_id: string
  type: string
  title: string
  body: string | null
  status: string | null
  owner: string | null
  occurred_at: string | null
  metadata?: Record<string, unknown> | null
}

export interface DecisionSource {
  ref_id: string
  type: string
  date: string | null
  owner: string | null
  /** Verbatim sentence from the record. */
  excerpt: string
}

export interface ImplementationRecord {
  ref_id: string
  type: string
  label: string
}

export interface DetectedDecision {
  kind: DecisionKind
  strength: DecisionStrength
  /** The verbatim source sentence, prefixed "Open: " for open decisions. */
  title: string
  /** Up to three shared subject tokens, sorted. */
  subjectTokens: string[]
  subject: string
  decided_at: string | null
  owner_recorded: string | null
  fingerprint: string
  evidence_hash: string
  implementation: ImplementationStatus
  /** True when no evidence record mentions a deployment. */
  caveat: string | null
  sources: DecisionSource[]
  implementation_records: ImplementationRecord[]
  earliest_source_ref: string
}

export interface DetectionResult {
  decisions: DetectedDecision[]
  scanned: number
}

interface Candidate {
  ref_id: string
  type: string
  date: string | null
  owner: string | null
  excerpt: string
  kind: DecisionKind
  strength: DecisionStrength
  subjectTokens: string[]
  order: number
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function matchesPhrase(text: string, phrase: string): boolean {
  const escaped = escapeRegExp(phrase)
  const suffix = phrase.includes(' ') ? '' : '(?:s|es|ed|ing|d)?'
  return new RegExp(`\\b${escaped}${suffix}\\b`, 'i').test(text)
}

function matchesAny(text: string, phrases: string[]): boolean {
  return phrases.some((phrase) => matchesPhrase(text, phrase))
}

const EXCLUDED_TOKENS = new Set([...GENERIC_TOKENS, ...STOPWORDS])

/** Subject tokens come from the candidate sentence plus its record title. */
export function subjectTokensOf(text: string): string[] {
  const tokens = tokenise(text).filter(
    (token) => token.length >= 4 && !EXCLUDED_TOKENS.has(token),
  )

  return [...new Set(tokens)].sort()
}

function dateOnly(value: string | null): string | null {
  return value ? value.slice(0, 10) : null
}

function byDateThenRef(a: DecisionSource, b: DecisionSource): number {
  if (a.date && b.date && a.date !== b.date) {
    return a.date.localeCompare(b.date)
  }

  if (a.date && !b.date) {
    return -1
  }

  if (!a.date && b.date) {
    return 1
  }

  return a.ref_id.localeCompare(b.ref_id)
}

/** One candidate per marker-bearing sentence, in reading order. */
function candidatesOf(record: DecisionRecord): Candidate[] {
  const results: Candidate[] = []
  const sentences = [...splitSentences(record.title), ...splitSentences(record.body ?? '')]
  const titleTokens = subjectTokensOf(record.title)
  let order = 0

  for (const sentence of sentences) {
    const text = sentence.trim()

    if (!text) {
      continue
    }

    if (matchesAny(text, HYPOTHETICAL_MARKERS)) {
      continue
    }

    let kind: DecisionKind
    let strength: DecisionStrength

    if (matchesAny(text, OPEN_MARKERS)) {
      kind = 'open'
      strength = 'weak'
    } else if (matchesAny(text, STRONG_MARKERS)) {
      kind = 'decided'
      strength = 'strong'
    } else if (matchesAny(text, WEAK_MARKERS)) {
      kind = 'decided'
      strength = 'weak'
    } else {
      continue
    }

    const sentenceTokens = subjectTokensOf(text)
    const tokens = [...new Set([...sentenceTokens, ...titleTokens])].sort()

    if (tokens.length === 0) {
      continue
    }

    results.push({
      ref_id: normaliseRef(record.ref_id),
      type: record.type,
      date: dateOnly(record.occurred_at),
      owner: record.owner?.trim() || null,
      excerpt: text,
      kind,
      strength,
      subjectTokens: tokens,
      order: order++,
    })
  }

  return results
}

function sharedTokens(a: string[], b: string[]): string[] {
  const set = new Set(b)
  return a.filter((token) => set.has(token))
}

function hasSharedToken(a: Candidate, b: Candidate): boolean {
  return sharedTokens(a.subjectTokens, b.subjectTokens).length > 0
}

/** Union-find over candidate indexes. */
function clusterCandidates(candidates: Candidate[], graph: Graph): Candidate[][] {
  const parent = candidates.map((_, index) => index)

  const find = (index: number): number => {
    let current = index
    while (parent[current] !== current) {
      parent[current] = parent[parent[current]]
      current = parent[current]
    }
    return current
  }

  const union = (a: number, b: number) => {
    const rootA = find(a)
    const rootB = find(b)
    if (rootA !== rootB) {
      parent[rootB] = rootA
    }
  }

  for (let i = 0; i < candidates.length; i += 1) {
    for (let j = i + 1; j < candidates.length; j += 1) {
      const a = candidates[i]
      const b = candidates[j]

      if (a.kind !== b.kind) continue
      if (a.ref_id === b.ref_id) continue

      const componentA = graph.componentOf.get(a.ref_id)
      const componentB = graph.componentOf.get(b.ref_id)

      if (componentA === undefined || componentA !== componentB) continue
      if (!hasSharedToken(a, b)) continue

      union(i, j)
    }
  }

  const groups = new Map<number, Candidate[]>()

  candidates.forEach((candidate, index) => {
    const root = find(index)
    const list = groups.get(root) ?? []
    list.push(candidate)
    groups.set(root, list)
  })

  return [...groups.values()]
}

function textOf(record: DecisionRecord): string {
  return `${record.title} ${record.body ?? ''}`.toLowerCase()
}

interface ImplementationResult {
  status: ImplementationStatus
  records: ImplementationRecord[]
  caveat: string | null
}

const CODE_LABEL = 'Merged code'
const CLOSED_LABEL = 'Closed tracking'
const WIP_LABEL = 'Work in progress'

/**
 * What the records show about implementation. Deployment is never inferred: a
 * merged change is code evidence, not proof that anything was released.
 */
export function computeImplementation(
  refs: string[],
  subjectTokens: string[],
  records: DecisionRecord[],
  graph: Graph,
): ImplementationResult {
  if (subjectTokens.length === 0) {
    return { status: 'none', records: [], caveat: null }
  }

  const sourceRefs = new Set(refs)
  const component = graph.componentOf.get(refs[0] ?? '')

  if (component === undefined) {
    return { status: 'none', records: [], caveat: null }
  }

  const code: ImplementationRecord[] = []
  const closed: ImplementationRecord[] = []
  const wip: ImplementationRecord[] = []
  let deploymentMentioned = false

  for (const record of records) {
    const ref = normaliseRef(record.ref_id)

    if (graph.componentOf.get(ref) !== component) continue
    if (sourceRefs.has(ref)) continue

    const text = textOf(record)
    const mentions = subjectTokens.some((token) =>
      new RegExp(`\\b${escapeRegExp(token)}\\b`, 'i').test(text),
    )

    if (!mentions) continue

    const status = normaliseStatus(record.status)
    const isMergedPr = record.type === 'pr' && status === 'merged'
    const isCode = record.type === 'commit' || isMergedPr
    const isTracking = record.type === 'issue' || record.type === 'task'
    const terminal = TERMINAL_STATUSES.includes(status)

    if (isCode) {
      code.push({ ref_id: ref, type: record.type, label: CODE_LABEL })
    } else if (isTracking && terminal) {
      closed.push({ ref_id: ref, type: record.type, label: CLOSED_LABEL })
    } else if (isTracking || record.type === 'pr') {
      wip.push({ ref_id: ref, type: record.type, label: WIP_LABEL })
    } else {
      continue
    }

    if (DEPLOYMENT_MARKERS.some((marker) => text.includes(marker))) {
      deploymentMentioned = true
    }
  }

  const evidence = [...code, ...closed, ...wip].sort((a, b) =>
    a.ref_id.localeCompare(b.ref_id),
  )

  const status: ImplementationStatus =
    code.length > 0 ? 'code_recorded' : wip.length > 0 ? 'in_progress' : 'none'

  return {
    status,
    records: evidence,
    caveat: deploymentMentioned ? null : DEPLOYMENT_CAVEAT,
  }
}

function buildDecision(cluster: Candidate[], records: DecisionRecord[], graph: Graph): DetectedDecision {
  // One source row per record: keep the first candidate sentence in reading order.
  const byRecord = new Map<string, Candidate>()

  for (const candidate of [...cluster].sort((a, b) => a.order - b.order)) {
    if (!byRecord.has(candidate.ref_id)) {
      byRecord.set(candidate.ref_id, candidate)
    }
  }

  const chosen = [...byRecord.values()]

  const sources: DecisionSource[] = chosen
    .map((candidate) => ({
      ref_id: candidate.ref_id,
      type: candidate.type,
      date: candidate.date,
      owner: candidate.owner,
      excerpt: candidate.excerpt,
    }))
    .sort(byDateThenRef)

  const earliest = sources[0]
  const kind = cluster[0].kind
  const strength: DecisionStrength = cluster.some((item) => item.strength === 'strong')
    ? 'strong'
    : 'weak'

  let shared = chosen[0]?.subjectTokens ?? []

  for (const candidate of chosen.slice(1)) {
    const next = sharedTokens(shared, candidate.subjectTokens)
    if (next.length > 0) {
      shared = next
    }
  }

  const subjectTokens = [...new Set(shared)].sort().slice(0, 3)

  // The fingerprint is anchored to the earliest source only, so a record that
  // joins the same decision later can never change it.
  const earliestCandidate = [...chosen].sort((a, b) => {
    if (a.date && b.date && a.date !== b.date) return a.date.localeCompare(b.date)
    if (a.date && !b.date) return -1
    if (!a.date && b.date) return 1
    return a.ref_id.localeCompare(b.ref_id)
  })[0]
  const fingerprintTokens = [...(earliestCandidate?.subjectTokens ?? [])]
    .sort()
    .slice(0, 3)

  const titleSource = earliest.excerpt.trim()
  const title = kind === 'open' ? `Open: ${titleSource}` : titleSource

  const sourceRefs = sources.map((source) => source.ref_id)

  const implementation: ImplementationResult =
    kind === 'open'
      ? { status: 'none', records: [], caveat: null }
      : computeImplementation(sourceRefs, subjectTokens, records, graph)

  const fingerprint = [
    'decision',
    kind,
    earliest.ref_id,
    fingerprintTokens.join(','),
  ].join('|')

  const evidenceText = [
    ...sources.map((source) => `${source.ref_id}|${source.excerpt}`),
    ...implementation.records.map((record) => record.ref_id),
  ]
    .sort()
    .join('\n')

  return {
    kind,
    strength,
    title,
    subjectTokens,
    subject: subjectTokens.join(', '),
    decided_at: earliest.date,
    owner_recorded: earliest.owner,
    fingerprint,
    evidence_hash: cyrb53(evidenceText),
    implementation: implementation.status,
    caveat: implementation.caveat,
    sources,
    implementation_records: implementation.records,
    earliest_source_ref: earliest.ref_id,
  }
}

/**
 * Deterministic, network-free decision detection over project records.
 * Rules decide; a person reviews and confirms in the database layer.
 */
export function detectDecisions(records: DecisionRecord[]): DetectionResult {
  const graph = buildGraph(
    records.map((record) => ({
      ref_id: normaliseRef(record.ref_id),
      title: record.title,
      body: record.body,
      metadata: record.metadata ?? null,
    })),
  )

  const candidates = records
    .filter((record) => SCANNED_RECORD_TYPES.includes(record.type))
    .flatMap((record) => candidatesOf(record))

  const clusters = clusterCandidates(candidates, graph)
  const decisions = clusters
    .map((cluster) => buildDecision(cluster, records, graph))
    .sort((a, b) => {
      if (a.decided_at && b.decided_at && a.decided_at !== b.decided_at) {
        return a.decided_at.localeCompare(b.decided_at)
      }
      if (a.decided_at && !b.decided_at) return -1
      if (!a.decided_at && b.decided_at) return 1
      return a.fingerprint.localeCompare(b.fingerprint)
    })

  return { decisions, scanned: records.length }
}

/** Payload shape accepted by upsert_decision_candidates(). */
export function toUpsertItem(decision: DetectedDecision): Record<string, unknown> {
  return {
    fingerprint: decision.fingerprint,
    kind: decision.kind,
    strength: decision.strength,
    title: decision.title,
    summary: null,
    subject: decision.subject,
    decided_at: decision.decided_at,
    owner: decision.owner_recorded,
    evidence_hash: decision.evidence_hash,
    sources: decision.sources.map((source, index) => ({
      ref_id: source.ref_id,
      excerpt: source.excerpt,
      position: index,
    })),
    implementation: decision.implementation_records.map((record) => record.ref_id),
  }
}
