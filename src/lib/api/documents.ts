import { buildEdges } from '@shared/engine/graph.ts'
import { fail } from '@/lib/api/client'
import { invalidateCache, PROJECT_CACHE_PREFIX } from '@/lib/api/cache'
import { getProject } from '@/lib/api/projects'
import { requireSupabase } from '@/lib/supabase'
import { buildDocument, computeSourceHash } from '@/lib/outputs'
import type {
  GenerationInput,
  OutputDecision,
  OutputRecord,
  OutputRelation,
  ReviewedFinding,
} from '@/lib/outputs'
import type {
  DocKind,
  DocumentRow,
  EvidenceStance,
  EvidenceState,
  FindingType,
  Json,
  RecordType,
} from '@/types/database'

/**
 * Output API. Generation is deterministic and local; the database stores
 * versions, provenance (source hash, stats, included finding ids) and approval.
 */

export const DOCUMENT_COLUMNS =
  'id, project_id, kind, title, content, status, created_at, version, previous_version_id, source_hash, stats, included_finding_ids, generated_at, edited, approved_by, approved_at, approval_note, updated_at, superseded'

const PAGE_SIZE = 500

function chunk<T>(items: T[], size: number): T[][] {
  const result: T[][] = []
  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size))
  }
  return result
}

export type DocumentErrorCode =
  | 'not_found'
  | 'immutable'
  | 'invalid_document'
  | 'not_allowed'
  | 'unknown'

export class DocumentError extends Error {
  readonly code: DocumentErrorCode

  constructor(code: DocumentErrorCode, message: string) {
    super(message)
    this.name = 'DocumentError'
    this.code = code
  }
}

function rawMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message
  }

  if (typeof error === 'object' && error !== null && 'message' in error) {
    const message = (error as { message: unknown }).message
    return typeof message === 'string' ? message : String(message)
  }

  return String(error)
}

/** Maps a Postgres/RPC failure to the message the outputs UI shows. */
export function mapDocumentError(error: unknown): DocumentError {
  if (error instanceof DocumentError) {
    return error
  }

  const message = rawMessage(error)

  if (message.includes('invalid_document')) {
    const detail = message.replace(/^.*invalid_document:\s*/i, '').trim()

    if (/not allowed|not owner|permission/i.test(message)) {
      return new DocumentError(
        'not_allowed',
        'You are not allowed to change documents in this project.',
      )
    }

    if (/approved documents cannot be edited|locked/i.test(message)) {
      return new DocumentError(
        'immutable',
        'This document is approved and locked. Generate a new version to make changes.',
      )
    }

    return new DocumentError(
      'invalid_document',
      detail.length > 0 ? detail : 'This document could not be saved.',
    )
  }

  return new DocumentError('unknown', message || 'The document could not be saved.')
}

function throwDocumentError(context: string, error: unknown): never {
  console.error(`[documents] ${context}`, error)
  throw mapDocumentError(error)
}

function isEvidenceState(value: unknown): value is EvidenceState {
  return value === 'verified' || value === 'partial' || value === 'conflicting' || value === 'unknown'
}

function isStance(value: unknown): value is EvidenceStance {
  return value === 'supports' || value === 'contradicts' || value === 'mentions'
}

function stringArray(value: Json | null | undefined): string[] {
  if (!Array.isArray(value)) {
    return []
  }

  return value.filter((item): item is string => typeof item === 'string')
}

export function parseEvidence(value: Json | null | undefined): ReviewedFinding['evidence'] {
  if (!Array.isArray(value)) {
    return []
  }

  const evidence: ReviewedFinding['evidence'] = []

  for (const entry of value) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      continue
    }

    const record = entry as Record<string, Json | undefined>
    const refId = record.ref_id
    const stance = record.stance

    if (typeof refId !== 'string' || !isStance(stance)) {
      continue
    }

    evidence.push({
      ref_id: refId,
      stance,
      label: typeof record.label === 'string' ? record.label : null,
      excerpt: typeof record.excerpt === 'string' ? record.excerpt : null,
      position: typeof record.position === 'number' ? record.position : evidence.length,
    })
  }

  return evidence.sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
}

interface RecordPageRow {
  id: string
  ref_id: string | null
  type: RecordType
  title: string
  body: string | null
  status: string | null
  owner: string | null
  occurred_at: string | null
  metadata: Json
}

export async function loadRecords(projectId: string): Promise<OutputRecord[]> {
  const client = requireSupabase()
  const records: OutputRecord[] = []

  for (let page = 0; page < 200; page += 1) {
    const { data, error } = await client
      .from('records')
      .select('id, ref_id, type, title, body, status, owner, occurred_at, metadata')
      .eq('project_id', projectId)
      .order('ref_id', { ascending: true })
      .order('id', { ascending: true })
      .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1)

    if (error) {
      throwDocumentError('loadRecords failed', error)
    }

    const rows = (data ?? []) as RecordPageRow[]

    for (const row of rows) {
      if (!row.ref_id) {
        continue
      }

      records.push({
        id: row.id,
        ref_id: row.ref_id,
        type: row.type,
        title: row.title,
        body: row.body,
        status: row.status,
        owner: row.owner,
        occurred_at: row.occurred_at,
        metadata: row.metadata ?? null,
      })
    }

    if (rows.length < PAGE_SIZE) {
      break
    }
  }

  return records
}

interface ReviewedViewRow {
  id: string
  project_id: string
  type: FindingType
  title: string
  effective_state: EvidenceState
  effective_summary: string | null
  recommended_action: string | null
  evidence_hash: string | null
  review_status: string
  evidence: Json
}

async function loadReviewedRows(projectId: string): Promise<ReviewedViewRow[]> {
  const client = requireSupabase()
  const rows: ReviewedViewRow[] = []

  for (let page = 0; page < 200; page += 1) {
    const { data, error } = await client
      .from('v_reviewed_findings')
      .select(
        'id, project_id, type, title, effective_state, effective_summary, recommended_action, evidence_hash, review_status, evidence',
      )
      .eq('project_id', projectId)
      .order('id', { ascending: true })
      .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1)

    if (error) {
      throwDocumentError('loadReviewedRows failed', error)
    }

    const pageRows = (data ?? []) as unknown as ReviewedViewRow[]
    rows.push(...pageRows)

    if (pageRows.length < PAGE_SIZE) {
      break
    }
  }

  return rows
}

interface FindingMetaRow {
  id: string
  caveats: Json
  open_questions: Json
}

interface ReviewNoteRow {
  finding_id: string
  note: string | null
  created_at: string
}

/**
 * Everything a generator needs, in a bounded number of round trips:
 * project, records (paged), reviewed findings (paged), their caveats and
 * questions, their latest review note, and the pending/rejected counts.
 */
interface AcceptedDecisionViewRow {
  id: string
  kind: string
  status: string
  title: string
  summary: string | null
  rationale: string | null
  decided_at: string | null
  owner: string | null
  evidence_hash: string | null
  superseded_by: string | null
  superseded_by_title: string | null
  records: Json
}

async function loadAcceptedDecisions(projectId: string): Promise<OutputDecision[]> {
  const client = requireSupabase()
  const rows: AcceptedDecisionViewRow[] = []

  for (let page = 0; page < 200; page += 1) {
    const { data, error } = await client
      .from('v_accepted_decisions')
      .select(
        'id, kind, status, title, summary, rationale, decided_at, owner, evidence_hash, superseded_by, superseded_by_title, records',
      )
      .eq('project_id', projectId)
      .order('id', { ascending: true })
      .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1)

    if (error) {
      throwDocumentError('loadAcceptedDecisions failed', error)
    }

    const pageRows = (data ?? []) as unknown as AcceptedDecisionViewRow[]
    rows.push(...pageRows)

    if (pageRows.length < PAGE_SIZE) {
      break
    }
  }

  // Related reviewed findings: query finding_records for the source records of
  // these decisions, then resolve finding titles.
  const sourceRecordIdsByDecision = new Map<string, string[]>()
  const allSourceRecordIds: string[] = []

  for (const row of rows) {
    const records = Array.isArray(row.records) ? row.records : []
    const roleFiltered: string[] = []
    for (const entry of records) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue
      const rec = entry as Record<string, Json | undefined>
      if (rec.role !== 'source') continue
      if (typeof rec.record_id === 'string') {
        roleFiltered.push(rec.record_id)
      }
    }
    sourceRecordIdsByDecision.set(row.id, roleFiltered)
    allSourceRecordIds.push(...roleFiltered)
  }

  const relatedTitlesByDecision = new Map<string, string[]>()

  if (allSourceRecordIds.length > 0) {
    const links: Array<{ finding_id: string; record_id: string }> = []
    for (const ids of chunk([...new Set(allSourceRecordIds)], 100)) {
      const { data, error } = await client
        .from('finding_records')
        .select('finding_id, record_id')
        .in('record_id', ids)

      if (error) {
        throwDocumentError('loadAcceptedDecisions finding links failed', error)
      }

      links.push(...((data ?? []) as Array<{ finding_id: string; record_id: string }>))
    }

    const findingIds = [...new Set(links.map((link) => link.finding_id))]
    const findingTitles = new Map<string, string>()

    if (findingIds.length > 0) {
      for (const ids of chunk(findingIds, 100)) {
        const { data, error } = await client
          .from('findings')
          .select('id, title, review_status, resolved_at')
          .in('id', ids)

        if (error) {
          throwDocumentError('loadAcceptedDecisions findings failed', error)
        }

        for (const row of (data ?? []) as Array<{
          id: string
          title: string
          review_status: string
          resolved_at: string | null
        }>) {
          if (row.resolved_at) continue
          if (row.review_status !== 'accepted' && row.review_status !== 'corrected') continue
          findingTitles.set(row.id, row.title)
        }
      }
    }

    const findingsByRecord = new Map<string, Set<string>>()
    for (const link of links) {
      const title = findingTitles.get(link.finding_id)
      if (!title) continue
      const set = findingsByRecord.get(link.record_id) ?? new Set<string>()
      set.add(title)
      findingsByRecord.set(link.record_id, set)
    }

    for (const [decisionId, sourceIds] of sourceRecordIdsByDecision) {
      const titles = new Set<string>()
      for (const recordId of sourceIds) {
        for (const title of findingsByRecord.get(recordId) ?? []) {
          titles.add(title)
        }
      }
      relatedTitlesByDecision.set(decisionId, [...titles].sort())
    }
  }

  const decisions: OutputDecision[] = []

  for (const row of rows) {
    const records = Array.isArray(row.records) ? row.records : []
    const sources: OutputDecision['sources'] = []
    const implementation: OutputDecision['implementation'] = []

    for (const entry of records) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue
      const rec = entry as Record<string, Json | undefined>
      const refId = typeof rec.ref_id === 'string' ? rec.ref_id : ''
      const title = typeof rec.title === 'string' ? rec.title : ''
      const role = typeof rec.role === 'string' ? rec.role : ''
      const excerpt = typeof rec.excerpt === 'string' ? rec.excerpt : null

      if (role === 'source') {
        sources.push({ refId, title, excerpt })
      } else if (role === 'implementation') {
        implementation.push({ refId, title })
      }
    }

    sources.sort((a, b) => a.refId.localeCompare(b.refId))
    implementation.sort((a, b) => a.refId.localeCompare(b.refId))

    const status = row.status === 'superseded' ? 'superseded' : 'accepted'
    const kind = row.kind === 'open' ? 'open' : 'decided'

    decisions.push({
      id: row.id,
      kind,
      status,
      title: row.title,
      summary: row.summary,
      rationale: row.rationale,
      decidedAt: row.decided_at,
      owner: row.owner,
      evidenceHash: row.evidence_hash,
      supersededByTitle: row.superseded_by_title,
      sources,
      implementation,
      relatedFindingTitles: relatedTitlesByDecision.get(row.id) ?? [],
    })
  }

  decisions.sort((a: OutputDecision, b: OutputDecision) => a.id.localeCompare(b.id))
  return decisions
}

export async function loadGenerationInput(projectId: string): Promise<GenerationInput> {
  const project = await getProject(projectId)

  if (!project) {
    throw new DocumentError('not_found', 'This project no longer exists.')
  }

  const client = requireSupabase()

  const [records, reviewedRows, findingsResult, decisions] = await Promise.all([
    loadRecords(projectId),
    loadReviewedRows(projectId),
    client
      .from('findings')
      .select('id, title, review_status, resolved_at')
      .eq('project_id', projectId)
      .is('resolved_at', null),
    loadAcceptedDecisions(projectId),
  ])

  if (findingsResult.error) {
    throwDocumentError('loadGenerationInput findings failed', findingsResult.error)
  }

  const findingRows = findingsResult.data ?? []
  const pendingTitles = findingRows
    .filter((row) => row.review_status === 'pending')
    .map((row) => row.title)
    .sort()
  const pendingCount = findingRows.filter((row) => row.review_status === 'pending').length
  const rejectedCount = findingRows.filter((row) => row.review_status === 'rejected').length

  const reviewedIds = reviewedRows
    .filter((row) => row.review_status === 'accepted' || row.review_status === 'corrected')
    .map((row) => row.id)

  const caveatsById = new Map<string, string[]>()
  const questionsById = new Map<string, string[]>()
  const noteById = new Map<string, string>()

  if (reviewedIds.length > 0) {
    const [metaResult, notesResult] = await Promise.all([
      client.from('findings').select('id, caveats, open_questions').in('id', reviewedIds),
      client
        .from('reviews')
        .select('finding_id, note, created_at')
        .in('finding_id', reviewedIds)
        .order('created_at', { ascending: false }),
    ])

    if (metaResult.error) {
      throwDocumentError('loadGenerationInput finding meta failed', metaResult.error)
    }

    if (notesResult.error) {
      throwDocumentError('loadGenerationInput reviews failed', notesResult.error)
    }

    for (const row of (metaResult.data ?? []) as FindingMetaRow[]) {
      caveatsById.set(row.id, stringArray(row.caveats))
      questionsById.set(row.id, stringArray(row.open_questions))
    }

    for (const row of (notesResult.data ?? []) as ReviewNoteRow[]) {
      if (!noteById.has(row.finding_id) && row.note?.trim()) {
        noteById.set(row.finding_id, row.note.trim())
      }
    }
  }

  const reviewedFindings: ReviewedFinding[] = []

  for (const row of reviewedRows) {
    if (row.review_status !== 'accepted' && row.review_status !== 'corrected') {
      continue
    }

    if (!isEvidenceState(row.effective_state)) {
      continue
    }

    reviewedFindings.push({
      id: row.id,
      type: row.type,
      title: row.title,
      effective_state: row.effective_state,
      effective_summary: row.effective_summary,
      recommended_action: row.recommended_action,
      caveats: caveatsById.get(row.id) ?? [],
      open_questions: questionsById.get(row.id) ?? [],
      evidence: parseEvidence(row.evidence),
      evidence_hash: row.evidence_hash,
      review_status: row.review_status,
      review_note: noteById.get(row.id) ?? null,
    })
  }

  const relations: OutputRelation[] = []
  const edgeRecords = records.map((record) => ({
    ref_id: record.ref_id,
    title: record.title,
    body: record.body,
    metadata:
      record.metadata && typeof record.metadata === 'object' && !Array.isArray(record.metadata)
        ? (record.metadata as Record<string, unknown>)
        : null,
  }))

  for (const key of [...buildEdges(edgeRecords).edges].sort()) {
    const [from, to] = key.split('|')
    relations.push({ from, to })
  }

  return {
    project: {
      id: project.id,
      name: project.name,
      description: project.description,
    },
    generatedAt: new Date().toISOString(),
    records,
    relations,
    reviewedFindings,
    pendingCount,
    pendingTitles,
    rejectedCount,
    decisions,
  }
}

/** Builds the markdown locally and stores it as a new draft version. */
export async function generateDocument(
  projectId: string,
  kind: DocKind,
): Promise<DocumentRow> {
  const input = await loadGenerationInput(projectId)
  const generated = buildDocument(kind, input)
  const client = requireSupabase()

  const { data: latest, error: latestError } = await client
    .from('documents')
    .select('id, version')
    .eq('project_id', projectId)
    .eq('kind', kind)
    .order('version', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (latestError) {
    throwDocumentError('generateDocument latest version failed', latestError)
  }

  const version = (latest?.version ?? 0) + 1

  const { data, error } = await client
    .from('documents')
    .insert({
      project_id: projectId,
      kind,
      title: generated.title,
      content: generated.markdown,
      status: 'draft',
      version,
      previous_version_id: latest?.id ?? null,
      source_hash: generated.sourceHash,
      stats: generated.stats as unknown as Json,
      included_finding_ids: generated.includedFindingIds,
      generated_at: input.generatedAt,
      edited: false,
    })
    .select(DOCUMENT_COLUMNS)
    .single()

  if (error) {
    throwDocumentError('generateDocument insert failed', error)
  }

  invalidateCache(PROJECT_CACHE_PREFIX)

  return data as unknown as DocumentRow
}

/** Every version, newest first. */
export async function listDocuments(projectId: string): Promise<DocumentRow[]> {
  const { data, error } = await requireSupabase()
    .from('documents')
    .select(DOCUMENT_COLUMNS)
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })

  if (error) {
    throwDocumentError('listDocuments failed', error)
  }

  return (data ?? []) as unknown as DocumentRow[]
}

export async function getDocument(id: string): Promise<DocumentRow | null> {
  const { data, error } = await requireSupabase()
    .from('documents')
    .select(DOCUMENT_COLUMNS)
    .eq('id', id)
    .maybeSingle()

  if (error) {
    throwDocumentError('getDocument failed', error)
  }

  return (data as unknown as DocumentRow | null) ?? null
}

/** Saves a hand edit on a draft. Approved documents are refused. */
export async function saveDraftEdit(id: string, content: string): Promise<DocumentRow> {
  if (content.trim().length === 0) {
    throw new DocumentError('invalid_document', 'The document cannot be empty.')
  }

  const client = requireSupabase()
  const { data: existing, error: readError } = await client
    .from('documents')
    .select('id, status')
    .eq('id', id)
    .maybeSingle()

  if (readError) {
    throwDocumentError('saveDraftEdit read failed', readError)
  }

  if (!existing) {
    throw new DocumentError('not_found', 'This document no longer exists.')
  }

  if (existing.status === 'accepted') {
    throw new DocumentError(
      'immutable',
      'This document is approved and locked. Generate a new version to make changes.',
    )
  }

  const { data, error } = await client
    .from('documents')
    .update({ content, edited: true })
    .eq('id', id)
    .select(DOCUMENT_COLUMNS)
    .single()

  if (error) {
    throwDocumentError('saveDraftEdit update failed', error)
  }

  invalidateCache(PROJECT_CACHE_PREFIX)

  return data as unknown as DocumentRow
}

export interface ApproveDocumentResult {
  documentId: string
  version: number
  approvedAt: string | null
}

export async function approveDocument(
  id: string,
  note: string | null,
): Promise<ApproveDocumentResult> {
  const { data, error } = await requireSupabase().rpc('approve_document', {
    p_document_id: id,
    p_note: note?.trim() || null,
  })

  if (error) {
    throwDocumentError('approveDocument failed', error)
  }

  const record =
    data && typeof data === 'object' && !Array.isArray(data)
      ? (data as Record<string, Json | undefined>)
      : {}

  invalidateCache(PROJECT_CACHE_PREFIX)

  return {
    documentId: typeof record.document_id === 'string' ? record.document_id : id,
    version: typeof record.version === 'number' ? record.version : 0,
    approvedAt: typeof record.approved_at === 'string' ? record.approved_at : null,
  }
}

export interface DocumentStaleness {
  document: DocumentRow | null
  currentHash: string | null
  stale: boolean
}

/** Compares the latest non-superseded version with today's generation input. */
export async function getStaleness(
  projectId: string,
  kind: DocKind,
): Promise<DocumentStaleness> {
  const { data, error } = await requireSupabase()
    .from('documents')
    .select(DOCUMENT_COLUMNS)
    .eq('project_id', projectId)
    .eq('kind', kind)
    .eq('superseded', false)
    .order('version', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) {
    throwDocumentError('getStaleness failed', error)
  }

  if (!data) {
    return { document: null, currentHash: null, stale: false }
  }

  const document = data as unknown as DocumentRow
  const input = await loadGenerationInput(projectId)
  const currentHash = computeSourceHash(input)

  return {
    document,
    currentHash,
    stale: document.source_hash !== currentHash,
  }
}

/** One generation input for all three cards, so the page loads it once. */
export async function getOutputsOverview(projectId: string): Promise<{
  input: GenerationInput
  documents: DocumentRow[]
  currentHash: string
  staleByKind: Record<DocKind, boolean>
}> {
  const [input, documents] = await Promise.all([loadGenerationInput(projectId), listDocuments(projectId)])
  const currentHash = computeSourceHash(input)

  const latestByKind = new Map<DocKind, DocumentRow>()

  for (const document of documents) {
    if (document.superseded) {
      continue
    }

    if (!latestByKind.has(document.kind)) {
      latestByKind.set(document.kind, document)
    }
  }

  return {
    input,
    documents,
    currentHash,
    staleByKind: {
      handover: Boolean(
        latestByKind.get('handover') &&
          latestByKind.get('handover')?.source_hash !== currentHash,
      ),
      feature_doc: Boolean(
        latestByKind.get('feature_doc') &&
          latestByKind.get('feature_doc')?.source_hash !== currentHash,
      ),
      agent_context: Boolean(
        latestByKind.get('agent_context') &&
          latestByKind.get('agent_context')?.source_hash !== currentHash,
      ),
    },
  }
}

export async function countDocuments(projectId: string): Promise<number> {
  const { count, error } = await requireSupabase()
    .from('documents')
    .select('*', { count: 'exact', head: true })
    .eq('project_id', projectId)

  if (error) {
    fail(error)
  }

  return count ?? 0
}
