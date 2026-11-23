import { DEPLOYMENT_MARKERS, normaliseStatus } from '@shared/engine/config.ts'
import { DEPLOYMENT_CAVEAT } from '@shared/engine/decisions/config.ts'
import { detectDecisions, toUpsertItem, type DecisionRecord } from '@shared/engine/decisions/index.ts'
import { invalidateCache, PROJECT_CACHE_PREFIX } from '@/lib/api/cache'
import { requireSupabase } from '@/lib/supabase'
import { loadRecords } from '@/lib/api/documents'
import type {
  DecisionAction,
  DecisionKind,
  DecisionOrigin,
  DecisionRecordRole,
  DecisionStatus,
  DecisionStrength,
  EvidenceState,
  Json,
  RecordType,
  ReviewStatus,
} from '@/types/database'

/**
 * Decisions API. Detection is deterministic and local; the database stores the
 * candidate, every human change and the append-only history.
 */

const DECISION_COLUMNS =
  'id, project_id, kind, status, title, summary, rationale, decided_at, owner, strength, origin, fingerprint, subject, evidence_hash, superseded_by, review_note, reviewed_at, reviewed_by, resolved_at, created_by, created_at, updated_at'

const EVENT_COLUMNS = 'id, decision_id, event, actor, note, data, created_at'

export type DecisionErrorCode =
  | 'not_found'
  | 'invalid_decision'
  | 'invalid_transition'
  | 'not_allowed'
  | 'unknown'

export class DecisionError extends Error {
  readonly code: DecisionErrorCode

  constructor(code: DecisionErrorCode, message: string) {
    super(message)
    this.name = 'DecisionError'
    this.code = code
  }
}

function rawMessage(error: unknown): string {
  if (error instanceof Error) return error.message

  if (typeof error === 'object' && error !== null && 'message' in error) {
    const message = (error as { message: unknown }).message
    return typeof message === 'string' ? message : String(message)
  }

  return String(error)
}

/** Maps a Postgres/RPC failure to the message the decisions UI shows. */
export function mapDecisionError(error: unknown): DecisionError {
  if (error instanceof DecisionError) return error

  const message = rawMessage(error)

  if (/invalid_transition/i.test(message)) {
    const detail = message.replace(/^.*invalid_transition:\s*/i, '').trim()
    return new DecisionError(
      'invalid_transition',
      detail.length > 0 ? detail : 'That change is not allowed for this decision.',
    )
  }

  if (/invalid_decision/i.test(message)) {
    const detail = message.replace(/^.*invalid_decision:\s*/i, '').trim()

    if (/not allowed|not owner|permission/i.test(message)) {
      return new DecisionError(
        'not_allowed',
        'You are not allowed to change decisions in this project.',
      )
    }

    return new DecisionError(
      'invalid_decision',
      detail.length > 0 ? detail : 'This decision could not be saved.',
    )
  }

  if (/no longer exists|not found|PGRST116/i.test(message)) {
    return new DecisionError('not_found', 'This decision no longer exists.')
  }

  return new DecisionError('unknown', message || 'The decision could not be saved.')
}

function throwDecisionError(context: string, error: unknown): never {
  console.error(`[decisions] ${context}`, error)
  throw mapDecisionError(error)
}

function asRecord(value: Json | null | undefined): Record<string, Json | undefined> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, Json | undefined>)
    : {}
}

function readCount(record: Record<string, Json | undefined>, key: string): number {
  const value = record[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

// ---------------------------------------------------------------------------
// Counts
// ---------------------------------------------------------------------------

export interface DecisionCounts {
  candidates: number
  accepted: number
  openAccepted: number
  openCandidates: number
  rejected: number
  superseded: number
  codeRecorded: number
  lastDetectedAt: string | null
}

export function emptyDecisionCounts(): DecisionCounts {
  return {
    candidates: 0,
    accepted: 0,
    openAccepted: 0,
    openCandidates: 0,
    rejected: 0,
    superseded: 0,
    codeRecorded: 0,
    lastDetectedAt: null,
  }
}

export function parseDecisionCounts(value: Json | null | undefined): DecisionCounts {
  const record = asRecord(value)

  return {
    candidates: readCount(record, 'candidates'),
    accepted: readCount(record, 'accepted'),
    openAccepted: readCount(record, 'open_accepted'),
    openCandidates: readCount(record, 'open_candidates'),
    rejected: readCount(record, 'rejected'),
    superseded: readCount(record, 'superseded'),
    codeRecorded: readCount(record, 'code_recorded'),
    lastDetectedAt:
      typeof record.last_detected_at === 'string' ? record.last_detected_at : null,
  }
}

/** Counts the Overview card shows. Stale decisions are excluded by the RPC. */
export function decisionCardCounts(counts: DecisionCounts): {
  identified: number
  confirmed: number
  open: number
  codeRecorded: number
} {
  const confirmed = Math.max(0, counts.accepted - counts.openAccepted)
  const candidateDecided = Math.max(0, counts.candidates - counts.openCandidates)

  return {
    identified: confirmed + candidateDecided,
    confirmed,
    open: counts.openAccepted + counts.openCandidates,
    codeRecorded: counts.codeRecorded,
  }
}

export async function decisionCounts(projectId: string): Promise<DecisionCounts> {
  const { data, error } = await requireSupabase().rpc('decision_counts', {
    p_project_id: projectId,
  })

  if (error) {
    throwDecisionError('decision_counts failed', error)
  }

  return parseDecisionCounts(data)
}

// ---------------------------------------------------------------------------
// Read models
// ---------------------------------------------------------------------------

export interface DecisionRecordLink {
  recordId: string
  refId: string
  type: RecordType
  title: string
  status: string | null
  owner: string | null
  occurredAt: string | null
  excerpt: string | null
  label: string | null
  position: number
  role: DecisionRecordRole
}

export interface DecisionRelatedFinding {
  id: string
  title: string
  state: EvidenceState
  reviewStatus: ReviewStatus
}

export interface DecisionItem {
  id: string
  projectId: string
  kind: DecisionKind
  status: DecisionStatus
  title: string
  summary: string | null
  rationale: string | null
  decidedAt: string | null
  owner: string | null
  strength: DecisionStrength | null
  origin: DecisionOrigin
  subject: string
  evidenceHash: string | null
  supersededBy: string | null
  supersededByTitle: string | null
  reviewNote: string | null
  reviewedAt: string | null
  resolvedAt: string | null
  createdAt: string
  updatedAt: string
  sources: DecisionRecordLink[]
  implementation: DecisionRecordLink[]
  implementationStatus: 'code_recorded' | 'in_progress' | 'none'
  caveat: string | null
  relatedFindings: DecisionRelatedFinding[]
}

export interface DecisionEvent {
  id: string
  event: string
  actor: string | null
  note: string | null
  createdAt: string
}

export interface DecisionDetail extends DecisionItem {
  events: DecisionEvent[]
}

interface DecisionRowShape {
  id: string
  project_id: string
  kind: DecisionKind
  status: DecisionStatus
  title: string
  summary: string | null
  rationale: string | null
  decided_at: string | null
  owner: string | null
  strength: DecisionStrength | null
  origin: DecisionOrigin
  fingerprint: string | null
  subject: string
  evidence_hash: string | null
  superseded_by: string | null
  review_note: string | null
  reviewed_at: string | null
  reviewed_by: string | null
  resolved_at: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

interface DecisionLinkRow {
  decision_id: string
  record_id: string
  role: DecisionRecordRole
  excerpt: string | null
  label: string | null
  position: number
}

interface LinkedRecordRow {
  id: string
  ref_id: string | null
  type: RecordType
  title: string
  body: string | null
  status: string | null
  owner: string | null
  occurred_at: string | null
}

function chunk<T>(items: T[], size: number): T[][] {
  const result: T[][] = []
  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size))
  }
  return result
}

async function loadLinks(decisionIds: string[]): Promise<DecisionLinkRow[]> {
  if (decisionIds.length === 0) return []

  const rows: DecisionLinkRow[] = []

  for (const ids of chunk(decisionIds, 100)) {
    const { data, error } = await requireSupabase()
      .from('decision_records')
      .select('decision_id, record_id, role, excerpt, label, position')
      .in('decision_id', ids)

    if (error) {
      throwDecisionError('loadLinks failed', error)
    }

    rows.push(...((data ?? []) as DecisionLinkRow[]))
  }

  return rows
}

async function loadLinkedRecords(recordIds: string[]): Promise<Map<string, LinkedRecordRow>> {
  const map = new Map<string, LinkedRecordRow>()

  for (const ids of chunk([...new Set(recordIds)], 100)) {
    const { data, error } = await requireSupabase()
      .from('records')
      .select('id, ref_id, type, title, body, status, owner, occurred_at')
      .in('id', ids)

    if (error) {
      throwDecisionError('loadLinkedRecords failed', error)
    }

    for (const row of (data ?? []) as LinkedRecordRow[]) {
      map.set(row.id, row)
    }
  }

  return map
}

interface FindingLinkRow {
  finding_id: string
  record_id: string
}

interface FindingRowShape {
  id: string
  title: string
  state: EvidenceState
  review_status: ReviewStatus
}

async function loadRelatedFindings(
  recordIds: string[],
): Promise<Map<string, DecisionRelatedFinding[]>> {
  const byRecord = new Map<string, DecisionRelatedFinding[]>()

  if (recordIds.length === 0) return byRecord

  const links: FindingLinkRow[] = []

  for (const ids of chunk([...new Set(recordIds)], 100)) {
    const { data, error } = await requireSupabase()
      .from('finding_records')
      .select('finding_id, record_id')
      .in('record_id', ids)

    if (error) {
      throwDecisionError('loadRelatedFindings links failed', error)
    }

    links.push(...((data ?? []) as FindingLinkRow[]))
  }

  if (links.length === 0) return byRecord

  const findingIds = [...new Set(links.map((link) => link.finding_id))]
  const findings = new Map<string, FindingRowShape>()

  for (const ids of chunk(findingIds, 100)) {
    const { data, error } = await requireSupabase()
      .from('findings')
      .select('id, title, state, review_status')
      .in('id', ids)
      .is('resolved_at', null)

    if (error) {
      throwDecisionError('loadRelatedFindings findings failed', error)
    }

    for (const row of (data ?? []) as FindingRowShape[]) {
      findings.set(row.id, row)
    }
  }

  for (const link of links) {
    const finding = findings.get(link.finding_id)
    if (!finding) continue

    const list = byRecord.get(link.record_id) ?? []
    if (!list.some((item) => item.id === finding.id)) {
      list.push({
        id: finding.id,
        title: finding.title,
        state: finding.state,
        reviewStatus: finding.review_status,
      })
    }
    byRecord.set(link.record_id, list)
  }

  return byRecord
}

function isCode(record: LinkedRecordRow): boolean {
  return record.type === 'commit' || (record.type === 'pr' && normaliseStatus(record.status) === 'merged')
}

function mentionsDeployment(record: LinkedRecordRow): boolean {
  const text = `${record.title} ${record.body ?? ''}`.toLowerCase()
  return DEPLOYMENT_MARKERS.some((marker) => text.includes(marker))
}

function toItem(
  row: DecisionRowShape,
  links: DecisionLinkRow[],
  records: Map<string, LinkedRecordRow>,
  findingsByRecord: Map<string, DecisionRelatedFinding[]>,
  supersededByTitle: string | null,
): DecisionItem {
  const toLink = (link: DecisionLinkRow): DecisionRecordLink | null => {
    const record = records.get(link.record_id)
    if (!record?.ref_id) return null

    return {
      recordId: link.record_id,
      refId: record.ref_id,
      type: record.type,
      title: record.title,
      status: record.status,
      owner: record.owner,
      occurredAt: record.occurred_at,
      excerpt: link.excerpt,
      label: link.label,
      position: link.position,
      role: link.role,
    }
  }

  const decisionLinks = links.filter((link) => link.decision_id === row.id)
  const sources = decisionLinks
    .filter((link) => link.role === 'source')
    .map(toLink)
    .filter((link): link is DecisionRecordLink => link !== null)
    .sort((a, b) => a.position - b.position || a.refId.localeCompare(b.refId))

  const implementation = decisionLinks
    .filter((link) => link.role === 'implementation')
    .map(toLink)
    .filter((link): link is DecisionRecordLink => link !== null)
    .sort((a, b) => a.refId.localeCompare(b.refId))

  const implementationRecords = implementation
    .map((link) => records.get(link.recordId))
    .filter((record): record is LinkedRecordRow => record !== undefined)

  const implementationStatus: DecisionItem['implementationStatus'] =
    row.kind === 'open'
      ? 'none'
      : implementationRecords.some(isCode)
        ? 'code_recorded'
        : implementation.length > 0
          ? 'in_progress'
          : 'none'

  const deploymentEvidenced = implementationRecords.some(mentionsDeployment)

  const relatedFindings: DecisionRelatedFinding[] = []
  for (const source of sources) {
    for (const finding of findingsByRecord.get(source.recordId) ?? []) {
      if (!relatedFindings.some((item) => item.id === finding.id)) {
        relatedFindings.push(finding)
      }
    }
  }

  return {
    id: row.id,
    projectId: row.project_id,
    kind: row.kind,
    status: row.status,
    title: row.title,
    summary: row.summary,
    rationale: row.rationale,
    decidedAt: row.decided_at,
    owner: row.owner,
    strength: row.strength,
    origin: row.origin,
    subject: row.subject,
    evidenceHash: row.evidence_hash,
    supersededBy: row.superseded_by,
    supersededByTitle,
    reviewNote: row.review_note,
    reviewedAt: row.reviewed_at,
    resolvedAt: row.resolved_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    sources,
    implementation,
    implementationStatus,
    caveat:
      row.kind === 'decided' && !deploymentEvidenced ? DEPLOYMENT_CAVEAT : null,
    relatedFindings,
  }
}

async function buildItems(rows: DecisionRowShape[]): Promise<DecisionItem[]> {
  if (rows.length === 0) return []

  const links = await loadLinks(rows.map((row) => row.id))
  const records = await loadLinkedRecords(links.map((link) => link.record_id))
  const findings = await loadRelatedFindings(
    links.filter((link) => link.role === 'source').map((link) => link.record_id),
  )

  const titles = new Map<string, string>()
  const supersededIds = rows
    .map((row) => row.superseded_by)
    .filter((id): id is string => typeof id === 'string')

  if (supersededIds.length > 0) {
    const { data, error } = await requireSupabase()
      .from('decisions')
      .select('id, title')
      .in('id', supersededIds)

    if (error) {
      throwDecisionError('buildItems superseded titles failed', error)
    }

    for (const row of data ?? []) {
      titles.set(row.id, row.title)
    }
  }

  return rows.map((row) =>
    toItem(
      row,
      links,
      records,
      findings,
      row.superseded_by ? (titles.get(row.superseded_by) ?? null) : null,
    ),
  )
}

export interface DecisionFilters {
  status?: DecisionStatus | 'all'
  kind?: DecisionKind | 'all'
  implementation?: DecisionItem['implementationStatus'] | 'all'
  search?: string
  includeResolved?: boolean
}

export interface DecisionListResult {
  items: DecisionItem[]
  counts: DecisionCounts
}

const STATUS_ORDER: Record<DecisionStatus, number> = {
  candidate: 0,
  accepted: 1,
  superseded: 2,
  rejected: 3,
}

export function filterDecisions(items: DecisionItem[], filters: DecisionFilters): DecisionItem[] {
  const search = filters.search?.trim().toLowerCase() ?? ''

  return items
    .filter((item) => {
      if (filters.status && filters.status !== 'all' && item.status !== filters.status) return false
      if (filters.kind && filters.kind !== 'all' && item.kind !== filters.kind) return false
      if (
        filters.implementation &&
        filters.implementation !== 'all' &&
        item.implementationStatus !== filters.implementation
      ) {
        return false
      }

      if (search.length > 0) {
        const haystack = [
          item.title,
          item.rationale ?? '',
          item.summary ?? '',
          item.owner ?? '',
          item.subject,
          ...item.sources.map((source) => `${source.refId} ${source.title}`),
        ]
          .join(' ')
          .toLowerCase()

        if (!haystack.includes(search)) return false
      }

      return true
    })
    .sort((a, b) => {
      if (STATUS_ORDER[a.status] !== STATUS_ORDER[b.status]) {
        return STATUS_ORDER[a.status] - STATUS_ORDER[b.status]
      }

      const da = a.decidedAt ?? ''
      const db = b.decidedAt ?? ''
      if (da !== db) return db.localeCompare(da)
      return a.title.localeCompare(b.title)
    })
}

export async function listDecisions(
  projectId: string,
  filters: DecisionFilters = {},
): Promise<DecisionListResult> {
  const client = requireSupabase()

  let query = client
    .from('decisions')
    .select(DECISION_COLUMNS)
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })

  if (!filters.includeResolved) {
    query = query.is('resolved_at', null)
  }

  if (filters.status && filters.status !== 'all') {
    query = query.eq('status', filters.status)
  }

  if (filters.kind && filters.kind !== 'all') {
    query = query.eq('kind', filters.kind)
  }

  const [rowsResult, counts] = await Promise.all([
    query,
    decisionCounts(projectId),
  ])

  if (rowsResult.error) {
    throwDecisionError('listDecisions failed', rowsResult.error)
  }

  const rows = (rowsResult.data ?? []) as unknown as DecisionRowShape[]
  const items = filterDecisions(await buildItems(rows), filters)

  return { items, counts }
}

export async function getDecision(id: string): Promise<DecisionDetail | null> {
  const client = requireSupabase()

  const { data, error } = await client
    .from('decisions')
    .select(DECISION_COLUMNS)
    .eq('id', id)
    .maybeSingle()

  if (error) {
    throwDecisionError('getDecision failed', error)
  }

  if (!data) return null

  const row = data as unknown as DecisionRowShape
  const [item] = await buildItems([row])

  const { data: events, error: eventsError } = await client
    .from('decision_events')
    .select(EVENT_COLUMNS)
    .eq('decision_id', id)
    .order('created_at', { ascending: true })

  if (eventsError) {
    throwDecisionError('getDecision events failed', eventsError)
  }

  return {
    ...item,
    events: (events ?? []).map((event) => ({
      id: event.id,
      event: event.event,
      actor: event.actor ?? null,
      note: event.note ?? null,
      createdAt: event.created_at,
    })),
  }
}

// ---------------------------------------------------------------------------
// Detection
// ---------------------------------------------------------------------------

export interface DetectionSummary {
  found: number
  created: number
  updated: number
  resolved: number
  recordsScanned: number
  lastDetectedAt: string | null
  /** Ready-to-show toast text. */
  message: string
}

export function detectionMessage(summary: {
  found: number
  created: number
  updated: number
}): string {
  const noun = summary.found === 1 ? 'decision' : 'decisions'
  const parts = [`Found ${summary.found} ${noun}`, `(${summary.created} new)`]

  if (summary.updated > 0) {
    parts.push(`${summary.updated} updated`)
  }

  return parts.join(' ')
}

export function parseDetectionSummary(value: Json | null | undefined): DetectionSummary {
  const record = asRecord(value)
  const summary = {
    found: readCount(record, 'found'),
    created: readCount(record, 'created'),
    updated: readCount(record, 'updated'),
    resolved: readCount(record, 'resolved'),
    recordsScanned: readCount(record, 'records_scanned'),
    lastDetectedAt:
      typeof record.last_detected_at === 'string' ? record.last_detected_at : null,
  }

  return { ...summary, message: detectionMessage(summary) }
}

/** Pure bridge between project records and the detector. */
export function detectFromRecords(records: DecisionRecord[]): ReturnType<typeof detectDecisions> {
  return detectDecisions(records)
}

export async function detectProjectDecisions(projectId: string): Promise<DetectionSummary> {
  const records = await loadRecords(projectId)
  const detection = detectDecisions(
    records.map((record) => ({
      ref_id: record.ref_id,
      type: record.type,
      title: record.title,
      body: record.body,
      status: record.status,
      owner: record.owner,
      occurred_at: record.occurred_at,
      metadata:
        record.metadata && typeof record.metadata === 'object' && !Array.isArray(record.metadata)
          ? (record.metadata as Record<string, unknown>)
          : null,
    })),
  )

  const { data, error } = await requireSupabase().rpc('upsert_decision_candidates', {
    p_project_id: projectId,
    p_items: detection.decisions.map(toUpsertItem) as unknown as Json,
  })

  if (error) {
    throwDecisionError('upsert_decision_candidates failed', error)
  }

  invalidateCache(PROJECT_CACHE_PREFIX)

  return parseDetectionSummary(data)
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

export interface ReviewDecisionFields {
  note?: string | null
  title?: string | null
  summary?: string | null
  rationale?: string | null
  decidedAt?: string | null
  owner?: string | null
  supersededBy?: string | null
}

export interface ReviewDecisionResult {
  decisionId: string
  status: DecisionStatus
  reviewedAt: string | null
  supersededBy: string | null
}

export async function reviewDecision(
  id: string,
  action: DecisionAction,
  fields: ReviewDecisionFields = {},
): Promise<ReviewDecisionResult> {
  const { data, error } = await requireSupabase().rpc('review_decision', {
    p_decision_id: id,
    p_action: action,
    p_note: fields.note?.trim() || null,
    p_title: fields.title?.trim() || null,
    p_summary: fields.summary ?? null,
    p_rationale: fields.rationale ?? null,
    p_decided_at: fields.decidedAt ?? null,
    p_owner: fields.owner ?? null,
    p_superseded_by: fields.supersededBy ?? null,
  })

  if (error) {
    throwDecisionError(`review_decision (${action}) failed`, error)
  }

  invalidateCache(PROJECT_CACHE_PREFIX)

  const record = asRecord(data)
  const status = record.status

  if (
    status !== 'candidate' &&
    status !== 'accepted' &&
    status !== 'rejected' &&
    status !== 'superseded'
  ) {
    throw new DecisionError('unknown', 'The decision was saved but the response was unreadable.')
  }

  return {
    decisionId: typeof record.decision_id === 'string' ? record.decision_id : id,
    status,
    reviewedAt: typeof record.reviewed_at === 'string' ? record.reviewed_at : null,
    supersededBy: typeof record.superseded_by === 'string' ? record.superseded_by : null,
  }
}

export interface ManualDecisionInput {
  kind: DecisionKind
  title: string
  summary?: string | null
  rationale?: string | null
  decidedAt?: string | null
  owner?: string | null
  refs?: string[]
}

/** Client-side validation mirrors the database limits, so errors are instant. */
export function validateManualDecision(input: ManualDecisionInput): string | null {
  const title = input.title.trim()

  if (input.kind !== 'decided' && input.kind !== 'open') {
    return 'Choose whether this decision is decided or open.'
  }

  if (title.length === 0) return 'A decision needs a title.'
  if (title.length > 200) return 'A title must be 200 characters or fewer.'
  if ((input.summary ?? '').length > 1000) return 'A summary must be 1000 characters or fewer.'
  if ((input.rationale ?? '').length > 1000) {
    return 'A rationale must be 1000 characters or fewer.'
  }

  return null
}

export async function createManualDecision(
  projectId: string,
  input: ManualDecisionInput,
): Promise<{ decisionId: string; status: DecisionStatus; title: string }> {
  const problem = validateManualDecision(input)

  if (problem) {
    throw new DecisionError('invalid_decision', problem)
  }

  const { data, error } = await requireSupabase().rpc('create_manual_decision', {
    p_project_id: projectId,
    p_kind: input.kind,
    p_title: input.title.trim(),
    p_summary: input.summary?.trim() || null,
    p_rationale: input.rationale?.trim() || null,
    p_decided_at: input.decidedAt || null,
    p_owner: input.owner?.trim() || null,
    p_refs: input.refs ?? [],
  })

  if (error) {
    throwDecisionError('create_manual_decision failed', error)
  }

  invalidateCache(PROJECT_CACHE_PREFIX)

  const record = asRecord(data)
  const status = record.status

  return {
    decisionId: typeof record.decision_id === 'string' ? record.decision_id : '',
    status:
      status === 'candidate' || status === 'accepted' || status === 'rejected' || status === 'superseded'
        ? status
        : 'accepted',
    title: typeof record.title === 'string' ? record.title : input.title.trim(),
  }
}

export function updateDecisionFields(
  id: string,
  fields: ReviewDecisionFields,
): Promise<ReviewDecisionResult> {
  return reviewDecision(id, 'edit', fields)
}

// ---------------------------------------------------------------------------
// Staleness
// ---------------------------------------------------------------------------

export interface DecisionStaleness {
  stale: boolean
  lastDetectedAt: string | null
  latestRecordChange: string | null
}

/** True when a record changed after the last detection run. */
export async function getDecisionStaleness(projectId: string): Promise<DecisionStaleness> {
  const client = requireSupabase()

  const { data, error } = await client
    .from('records')
    .select('updated_at')
    .eq('project_id', projectId)
    .order('updated_at', { ascending: false })
    .limit(1)

  if (error) {
    throwDecisionError('getDecisionStaleness records failed', error)
  }

  const latestRecordChange = data?.[0]?.updated_at ?? null
  const counts = await decisionCounts(projectId)

  return {
    stale: Boolean(
      latestRecordChange &&
        counts.lastDetectedAt &&
        latestRecordChange > counts.lastDetectedAt,
    ),
    lastDetectedAt: counts.lastDetectedAt,
    latestRecordChange,
  }
}

/** Labels used by the card and drawer. */
export const DECISION_STATUS_LABEL: Record<DecisionStatus, string> = {
  candidate: 'Candidate',
  accepted: 'Accepted',
  rejected: 'Rejected',
  superseded: 'Superseded',
}

export const IMPLEMENTATION_LABEL: Record<DecisionItem['implementationStatus'], string> = {
  code_recorded: 'Merged code recorded',
  in_progress: 'Work in progress',
  none: 'No code evidence',
}

/** DISCUSS / TRACK / CODE labels for the evidence trail. */
export function evidenceLabel(link: DecisionRecordLink): string {
  if (link.role === 'source') {
    return link.type === 'meeting' || link.type === 'document' ? 'DISCUSSION' : 'ISSUE TRACKING'
  }

  if (link.type === 'commit' || (link.type === 'pr' && normaliseStatus(link.status) === 'merged')) {
    return 'MERGED CODE'
  }

  if (link.label?.trim()) return link.label.trim().toUpperCase()

  return 'CODE EVIDENCE'
}
