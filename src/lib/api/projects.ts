import { fail } from '@/lib/api/client'
import { invalidateCache, PROJECT_CACHE_PREFIX } from '@/lib/api/cache'
import { requireSupabase } from '@/lib/supabase'
import type {
  AnalysisRunStatus,
  DocKind,
  DocStatus,
  EvidenceState,
  Json,
  ProjectRow,
  RecordType,
  ReviewStatus,
} from '@/types/database'
import type { FindingsByState } from '@/lib/api/findings'
import { parseReviewCounts, type ReviewCounts } from '@/lib/api/reviews'
import { parseDecisionCounts, type DecisionCounts } from '@/lib/api/decisions'
import { countLinks } from '@/lib/links'

export interface ProjectSummary {
  id: string
  workspaceId: string
  name: string
  description: string | null
  createdAt: string
  recordCount: number
}

export interface CreateProjectInput {
  name: string
  description: string
}

const PROJECT_COLUMNS = 'id, workspace_id, name, description, created_at'

function toSummary(row: ProjectRow, recordCount: number): ProjectSummary {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    name: row.name,
    description: row.description,
    createdAt: row.created_at,
    recordCount,
  }
}

export async function listProjects(workspaceId: string): Promise<ProjectSummary[]> {
  const client = requireSupabase()

  const { data, error } = await client
    .from('projects')
    .select(PROJECT_COLUMNS)
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: false })

  if (error) {
    fail(error)
  }

  if (data.length === 0) {
    return []
  }

  const projectIds = data.map((row) => row.id)

  const { data: records, error: recordsError } = await client
    .from('records')
    .select('project_id')
    .in('project_id', projectIds)

  if (recordsError) {
    fail(recordsError)
  }

  const counts = new Map<string, number>()

  for (const record of records) {
    counts.set(record.project_id, (counts.get(record.project_id) ?? 0) + 1)
  }

  return data.map((row) => toSummary(row, counts.get(row.id) ?? 0))
}

export async function getProject(projectId: string): Promise<ProjectRow | null> {
  const { data, error } = await requireSupabase()
    .from('projects')
    .select(PROJECT_COLUMNS)
    .eq('id', projectId)
    .maybeSingle()

  if (error) {
    fail(error)
  }

  return data
}

export async function createProject(
  workspaceId: string,
  input: CreateProjectInput,
): Promise<ProjectRow> {
  const description = input.description.trim()

  const { data, error } = await requireSupabase()
    .from('projects')
    .insert({
      workspace_id: workspaceId,
      name: input.name.trim(),
      description: description.length > 0 ? description : null,
    })
    .select(PROJECT_COLUMNS)
    .single()

  if (error) {
    fail(error)
  }

  return data
}

export interface UpdateProjectInput {
  name?: string
  description?: string | null
}

/** Renames or re-describes a project. Description is stored as null when blank. */
export async function updateProject(
  projectId: string,
  input: UpdateProjectInput,
): Promise<ProjectRow> {
  const payload: { name?: string; description?: string | null } = {}

  if (input.name !== undefined) {
    payload.name = input.name.trim()
  }

  if (input.description !== undefined) {
    const description = input.description?.trim() ?? ''
    payload.description = description.length > 0 ? description : null
  }

  const { data, error } = await requireSupabase()
    .from('projects')
    .update(payload)
    .eq('id', projectId)
    .select(PROJECT_COLUMNS)
    .single()

  if (error) {
    fail(error)
  }

  invalidateCache(PROJECT_CACHE_PREFIX)
  return data
}

export async function deleteProject(projectId: string): Promise<void> {
  const { error } = await requireSupabase().from('projects').delete().eq('id', projectId)

  if (error) {
    fail(error)
  }

  invalidateCache(PROJECT_CACHE_PREFIX)
}

// ---------------------------------------------------------------------------
// Project summary
// ---------------------------------------------------------------------------

export type ProjectActivityKind = 'record' | 'source' | 'finding' | 'review' | 'document'

export interface ProjectActivityItem {
  id: string
  kind: ProjectActivityKind
  title: string
  detail?: string
  at: string
  refId?: string
}

export interface ProjectAnalysisInfo {
  id: string
  status: AnalysisRunStatus
  rulesVersion: string | null
  startedAt: string
  finishedAt: string | null
  recordCount: number | null
}

export interface ProjectDocumentCounts {
  total: number
  handovers: number
  featureDocs: number
  agentContexts: number
  approved: number
}

export interface ProjectSummaryData {
  recordTotal: number
  /** Connections between records (references and blocked_by) in the project. */
  linkTotal: number
  typeCounts: Record<RecordType, number>
  sourceCount: number
  findings: FindingsByState
  documentCount: number
  /** Document counts by output kind, used by the checklist and stats. */
  documents: ProjectDocumentCounts
  latestRun: ProjectAnalysisInfo | null
  activity: ProjectActivityItem[]
  /** Most recent record change, used for the stale-analysis banner. */
  lastRecordChange: string | null
  /** Review counts from review_counts(); null when the migration is missing. */
  reviews: ReviewCounts | null
  /** Decision counts from decision_counts(); null when the migration is missing. */
  decisions: DecisionCounts | null
}

export const LATEST_ACTIVITY_LIMIT = 8

export function emptyTypeCounts(): Record<RecordType, number> {
  return { document: 0, meeting: 0, issue: 0, task: 0, pr: 0, commit: 0 }
}

export function emptyFindingsByState(): FindingsByState {
  return { verified: 0, partial: 0, conflicting: 0, unknown: 0 }
}

export interface SummaryRecordInput {
  ref_id: string | null
  type: RecordType
  title: string
  body?: string | null
  created_at: string
  updated_at: string | null
  metadata?: Json
}

export interface SummaryFindingInput {
  id: string
  title: string
  state: EvidenceState
  review_status: ReviewStatus
  created_at: string
  updated_at: string
  resolved_at: string | null
}

export interface SummarySourceInput {
  id: string
  name: string
  file_name: string | null
  created_at: string
}

export interface SummaryRunInput {
  id: string
  status: AnalysisRunStatus
  rules_version: string | null
  started_at: string
  finished_at: string | null
  record_count: number | null
}

export interface SummaryDocumentInput {
  id: string
  kind: DocKind
  title: string
  status: DocStatus
  version: number
  generated_at: string | null
  approved_at: string | null
  created_at: string
}

export interface ProjectSummaryInput {
  records: SummaryRecordInput[]
  /** Exact count from the query; falls back to the row count. */
  recordTotal: number | null
  findings: SummaryFindingInput[]
  sources: SummarySourceInput[]
  documentCount: number
  /** Best-effort document rows; absent before 010_documents_versions.sql. */
  documents?: SummaryDocumentInput[]
  latestRun: SummaryRunInput | null
  reviewCounts?: ReviewCounts | null
  decisionCounts?: DecisionCounts | null
}

const REVIEW_LABELS: Record<ReviewStatus, string> = {
  pending: 'Pending review',
  accepted: 'Accepted',
  corrected: 'Corrected',
  rejected: 'Rejected',
}

const DOCUMENT_LABELS: Record<DocKind, string> = {
  handover: 'Developer handover',
  feature_doc: 'Feature briefs',
  agent_context: 'Agent context file',
}

/**
 * Pure mapping from query rows to the summary the project page renders.
 * Kept separate from Supabase so it can be tested directly.
 */
export function mapProjectSummary(input: ProjectSummaryInput): ProjectSummaryData {
  const typeCounts = emptyTypeCounts()

  for (const record of input.records) {
    typeCounts[record.type] += 1
  }

  const findings = emptyFindingsByState()
  const activity: ProjectActivityItem[] = []
  let lastRecordChange: string | null = null

  for (const finding of input.findings) {
    if (!finding.resolved_at) {
      findings[finding.state] += 1
    }

    activity.push({
      id: `finding:${finding.id}`,
      kind: 'finding',
      title: finding.title,
      at: finding.created_at,
    })

    if (finding.review_status !== 'pending') {
      activity.push({
        id: `review:${finding.id}`,
        kind: 'review',
        title: finding.title,
        detail: REVIEW_LABELS[finding.review_status],
        at: finding.updated_at,
      })
    }
  }

  for (const record of input.records) {
    activity.push({
      id: `record:${record.ref_id ?? record.title}`,
      kind: 'record',
      title: record.title,
      detail: record.ref_id ?? 'Record',
      at: record.created_at,
      refId: record.ref_id ?? undefined,
    })

    const changed = record.updated_at ?? record.created_at
    if (!lastRecordChange || changed > lastRecordChange) {
      lastRecordChange = changed
    }
  }

  for (const source of input.sources) {
    activity.push({
      id: `source:${source.id}`,
      kind: 'source',
      title: source.file_name ?? source.name,
      detail: 'Source added',
      at: source.created_at,
    })
  }

  const documents: SummaryDocumentInput[] = input.documents ?? []

  for (const document of documents) {
    activity.push({
      id: `document-generated:${document.id}`,
      kind: 'document',
      title: `${DOCUMENT_LABELS[document.kind]} v${document.version}`,
      detail: 'Generated',
      at: document.generated_at ?? document.created_at,
    })

    if (document.approved_at) {
      activity.push({
        id: `document-approved:${document.id}`,
        kind: 'document',
        title: `${DOCUMENT_LABELS[document.kind]} v${document.version}`,
        detail: 'Approved',
        at: document.approved_at,
      })
    }
  }

  activity.sort((a, b) => b.at.localeCompare(a.at))

  return {
    recordTotal: input.recordTotal ?? input.records.length,
    linkTotal: countLinks(input.records),
    typeCounts,
    sourceCount: input.sources.length,
    findings,
    documentCount: input.documentCount,
    documents: {
      total: input.documents?.length ?? input.documentCount,
      handovers: documents.filter((document) => document.kind === 'handover').length,
      featureDocs: documents.filter((document) => document.kind === 'feature_doc').length,
      agentContexts: documents.filter((document) => document.kind === 'agent_context').length,
      approved: documents.filter((document) => document.status === 'accepted').length,
    },
    latestRun: input.latestRun
      ? {
          id: input.latestRun.id,
          status: input.latestRun.status,
          rulesVersion: input.latestRun.rules_version,
          startedAt: input.latestRun.started_at,
          finishedAt: input.latestRun.finished_at,
          recordCount: input.latestRun.record_count,
        }
      : null,
    activity: activity.slice(0, LATEST_ACTIVITY_LIMIT),
    lastRecordChange,
    reviews: input.reviewCounts ?? null,
    decisions: input.decisionCounts ?? null,
  }
}

/**
 * Everything the project page header and Overview tab need.
 *
 * Two sequential round trips only:
 *   1. records + findings in parallel
 *   2. sources + documents count + latest analysis run in parallel
 * No per-record or per-finding follow-up queries.
 */
export async function getProjectSummary(projectId: string): Promise<ProjectSummaryData> {
  const client = requireSupabase()

  const [recordsResult, findingsResult] = await Promise.all([
    client
      .from('records')
      .select('ref_id, type, title, body, created_at, updated_at, metadata', { count: 'exact' })
      .eq('project_id', projectId),
    client
      .from('findings')
      .select('id, title, state, review_status, created_at, updated_at, resolved_at')
      .eq('project_id', projectId),
  ])

  if (recordsResult.error) {
    fail(recordsResult.error)
  }

  if (findingsResult.error) {
    fail(findingsResult.error)
  }

  // Documents gained version columns in 010. Read those rows when available and
  // fall back to a plain count so the project page still loads before the
  // migration is applied.
  const documentsResult = await client
    .from('documents')
    .select('id, kind, title, status, version, generated_at, approved_at, created_at')
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })

  if (documentsResult.error) {
    console.error('[projects] document rows unavailable, counting only', documentsResult.error)
  }

  const [sourcesResult, documentCountResult, runResult, reviewResult, decisionResult] = await Promise.all([
    client
      .from('sources')
      .select('id, name, file_name, created_at')
      .eq('project_id', projectId)
      .order('created_at', { ascending: false }),
    documentsResult.error
      ? client.from('documents').select('id', { count: 'exact', head: true }).eq('project_id', projectId)
      : Promise.resolve({ data: null, error: null, count: documentsResult.data?.length ?? 0 }),
    client
      .from('analysis_runs')
      .select('id, status, rules_version, started_at, finished_at, record_count')
      .eq('project_id', projectId)
      .order('started_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    client.rpc('review_counts', { p_project_id: projectId }),
    client.rpc('decision_counts', { p_project_id: projectId }),
  ])

  if (sourcesResult.error) {
    fail(sourcesResult.error)
  }

  if (documentCountResult.error) {
    fail(documentCountResult.error)
  }

  if (runResult.error) {
    fail(runResult.error)
  }

  // review_counts arrives with 009_review_workflow.sql. Until it is applied the
  // rest of the summary still renders, without the progress bar.
  if (reviewResult.error) {
    console.error('[projects] review_counts failed', reviewResult.error)
  }

  if (decisionResult.error) {
    console.error('[projects] decision_counts failed', decisionResult.error)
  }

  return mapProjectSummary({
    records: recordsResult.data ?? [],
    recordTotal: recordsResult.count,
    findings: findingsResult.data ?? [],
    sources: (sourcesResult.data ?? []).map((source) => ({
      id: source.id,
      name: source.name,
      file_name: source.file_name ?? null,
      created_at: source.created_at,
    })),
    documentCount: documentCountResult.count ?? documentsResult.data?.length ?? 0,
    documents: documentsResult.error
      ? undefined
      : ((documentsResult.data ?? []) as SummaryDocumentInput[]),
    latestRun: runResult.data ?? null,
    reviewCounts: reviewResult.error ? null : parseReviewCounts(reviewResult.data),
    decisionCounts: decisionResult.error
      ? null
      : parseDecisionCounts(decisionResult.data),
  })
}
