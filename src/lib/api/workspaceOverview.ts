import { decisionCounts, type DecisionCounts } from '@/lib/api/decisions'
import type { ProjectSummary } from '@/lib/api/projects'
import { reviewCounts, type ReviewCounts } from '@/lib/api/reviews'
import { computeSourceHashParts, isDocumentStale } from '@/lib/outputs'
import { requireSupabase } from '@/lib/supabase'
import type {
  OverviewDocument,
  OverviewFinding,
  OverviewRecord,
  OverviewRun,
  ProjectFacts,
} from '@/lib/overview/types'
import type {
  AnalysisRunStatus,
  DocKind,
  DocStatus,
  EvidenceState,
  Json,
  RecordType,
  ReviewStatus,
} from '@/types/database'

/**
 * Read-only loader for the Overview command center and the Inbox bell.
 *
 * One batched query per table for up to ten projects, plus the existing
 * review_counts / decision_counts RPCs. No writes and no new schema.
 */

export const OVERVIEW_PROJECT_CAP = 10

interface RecordRow {
  id: string
  project_id: string
  ref_id: string | null
  type: RecordType
  title: string
  body: string | null
  metadata: unknown
  status: string | null
  owner: string | null
  occurred_at: string | null
  updated_at: string | null
}

interface FindingRow {
  project_id: string
  id: string
  title: string
  state: EvidenceState
  review_status: ReviewStatus
  resolved_at: string | null
  created_at: string
  updated_at: string
}

interface DocumentRow {
  project_id: string
  kind: DocKind
  status: DocStatus
  version: number
  superseded: boolean
  generated_at: string | null
  source_hash: string | null
}

interface RunRow {
  project_id: string
  id: string
  status: AnalysisRunStatus
  finished_at: string | null
  error: string | null
}

/** Only the fields computeSourceHashParts reads. */
interface HashFindingRow {
  project_id: string
  id: string
  effective_state: EvidenceState
  effective_summary: string | null
  evidence_hash: string | null
  review_status: ReviewStatus
}

interface HashDecisionRow {
  project_id: string
  id: string
  title: string
  status: string
  rationale: string | null
  evidence_hash: string | null
}

function toRecord(row: RecordRow): OverviewRecord {
  return {
    refId: row.ref_id ?? '',
    type: row.type,
    title: row.title,
    body: row.body,
    metadata: row.metadata,
    status: row.status,
    owner: row.owner,
    occurredAt: row.occurred_at,
    updatedAt: row.updated_at,
  }
}

function toFinding(row: FindingRow): OverviewFinding {
  return {
    id: row.id,
    title: row.title,
    state: row.state,
    reviewStatus: row.review_status,
    resolvedAt: row.resolved_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

async function safeReviewCounts(projectId: string): Promise<ReviewCounts | null> {
  try {
    return await reviewCounts(projectId)
  } catch (error) {
    console.error('[overview] review_counts failed', projectId, error)
    return null
  }
}

async function safeDecisionCounts(projectId: string): Promise<DecisionCounts | null> {
  try {
    return await decisionCounts(projectId)
  } catch (error) {
    console.error('[overview] decision_counts failed', projectId, error)
    return null
  }
}

/**
 * Loads facts for the most recently created projects. Projects beyond the cap
 * are ignored so the bell stays within a few round trips.
 */
export async function loadWorkspaceOverview(
  projects: ProjectSummary[],
  cap: number = OVERVIEW_PROJECT_CAP,
): Promise<ProjectFacts[]> {
  const selected = projects.slice(0, Math.max(0, Math.floor(cap)))

  if (selected.length === 0) {
    return []
  }

  const client = requireSupabase()
  const ids = selected.map((project) => project.id)

  const [
    recordsResult,
    findingsResult,
    documentsResult,
    runsResult,
    hashFindingsResult,
    hashDecisionsResult,
    counts,
  ] = await Promise.all([
      client
        .from('records')
        .select(
          'id, project_id, ref_id, type, title, body, metadata, status, owner, occurred_at, updated_at',
        )
        .in('project_id', ids),
      client
        .from('findings')
        .select(
          'project_id, id, title, state, review_status, resolved_at, created_at, updated_at',
        )
        .in('project_id', ids),
      client
        .from('documents')
        .select('project_id, kind, status, version, superseded, generated_at, source_hash')
        .in('project_id', ids),
      client
        .from('analysis_runs')
        .select('project_id, id, status, finished_at, error')
        .in('project_id', ids)
        .order('started_at', { ascending: false }),
      // Two batched reads supply the same fields the generation hash uses, so
      // staleness agrees with getStaleness without loading full inputs per project.
      client
        .from('v_reviewed_findings')
        .select('project_id, id, effective_state, effective_summary, evidence_hash, review_status')
        .in('project_id', ids),
      client
        .from('v_accepted_decisions')
        .select('project_id, id, title, status, rationale, evidence_hash')
        .in('project_id', ids),
      Promise.all([
        ...ids.map(async (id) => [id, await safeReviewCounts(id)] as const),
        ...ids.map(async (id) => [id, await safeDecisionCounts(id)] as const),
      ]),
    ])

  if (recordsResult.error) {
    throw recordsResult.error
  }

  if (findingsResult.error) {
    throw findingsResult.error
  }

  if (documentsResult.error) {
    console.error('[overview] document rows unavailable', documentsResult.error)
  }

  if (runsResult.error) {
    console.error('[overview] analysis runs unavailable', runsResult.error)
  }

  const hashAvailable = !hashFindingsResult.error && !hashDecisionsResult.error

  if (hashFindingsResult.error) {
    console.error('[overview] reviewed findings unavailable for staleness', hashFindingsResult.error)
  }

  if (hashDecisionsResult.error) {
    console.error('[overview] accepted decisions unavailable for staleness', hashDecisionsResult.error)
  }

  const reviewsByProject = new Map<string, ReviewCounts | null>()
  const decisionsByProject = new Map<string, DecisionCounts | null>()

  for (const [index, entry] of counts.entries()) {
    if (index < ids.length) {
      reviewsByProject.set(entry[0], entry[1] as ReviewCounts | null)
    } else {
      decisionsByProject.set(entry[0], entry[1] as DecisionCounts | null)
    }
  }

  const recordsByProject = new Map<string, RecordRow[]>()
  for (const row of (recordsResult.data ?? []) as RecordRow[]) {
    const list = recordsByProject.get(row.project_id) ?? []
    list.push(row)
    recordsByProject.set(row.project_id, list)
  }

  const findingsByProject = new Map<string, FindingRow[]>()
  for (const row of (findingsResult.data ?? []) as FindingRow[]) {
    const list = findingsByProject.get(row.project_id) ?? []
    list.push(row)
    findingsByProject.set(row.project_id, list)
  }

  const hashFindingsByProject = new Map<string, HashFindingRow[]>()
  for (const row of (hashFindingsResult.data ?? []) as HashFindingRow[]) {
    if (row.review_status !== 'accepted' && row.review_status !== 'corrected') continue
    const list = hashFindingsByProject.get(row.project_id) ?? []
    list.push(row)
    hashFindingsByProject.set(row.project_id, list)
  }

  const hashDecisionsByProject = new Map<string, HashDecisionRow[]>()
  for (const row of (hashDecisionsResult.data ?? []) as HashDecisionRow[]) {
    const list = hashDecisionsByProject.get(row.project_id) ?? []
    list.push(row)
    hashDecisionsByProject.set(row.project_id, list)
  }

  const documentsByProject = new Map<string, DocumentRow[]>()
  for (const row of (documentsResult.data ?? []) as DocumentRow[]) {
    if (row.superseded) continue
    const list = documentsByProject.get(row.project_id) ?? []
    list.push(row)
    documentsByProject.set(row.project_id, list)
  }

  const latestRunByProject = new Map<string, OverviewRun>()
  const seenRuns = new Set<string>()

  for (const row of (runsResult.data ?? []) as RunRow[]) {
    if (seenRuns.has(row.project_id)) continue
    seenRuns.add(row.project_id)
    latestRunByProject.set(row.project_id, {
      id: row.id,
      status: row.status,
      finishedAt: row.finished_at,
      error: row.error,
    })
  }

  return selected.map((project) => {
    const recordRows = recordsByProject.get(project.id) ?? []
    const findings = (findingsByProject.get(project.id) ?? []).map(toFinding)

    let latestRecordChange: string | null = null
    for (const row of recordRows) {
      const changed = row.updated_at ?? null
      if (changed && (!latestRecordChange || changed > latestRecordChange)) {
        latestRecordChange = changed
      }
    }

    // Latest non-superseded version per document kind.
    const latestDocuments = new Map<DocKind, DocumentRow>()
    for (const row of documentsByProject.get(project.id) ?? []) {
      const current = latestDocuments.get(row.kind)
      if (!current || row.version > current.version) {
        latestDocuments.set(row.kind, row)
      }
    }

    const currentHash = hashAvailable
      ? computeSourceHashParts({
          findings: hashFindingsByProject.get(project.id) ?? [],
          records: recordRows.map((row) => ({
            id: row.id,
            ref_id: row.ref_id ?? '',
            type: row.type,
            title: row.title,
            body: row.body,
            status: row.status,
            owner: row.owner,
            occurred_at: row.occurred_at,
            metadata: row.metadata as Json,
          })),
          decisions: (hashDecisionsByProject.get(project.id) ?? []).map((row) => ({
            id: row.id,
            title: row.title,
            status: row.status,
            rationale: row.rationale,
            evidenceHash: row.evidence_hash,
          })),
        })
      : null

    const documents: OverviewDocument[] = [...latestDocuments.values()].map((row) => ({
      kind: row.kind,
      status: row.status,
      version: row.version,
      generatedAt: row.generated_at,
      sourceHash: row.source_hash,
      stale: isDocumentStale(row.source_hash, currentHash),
    }))

    const activityAt = [project.createdAt, latestRecordChange]
      .filter((value): value is string => typeof value === 'string')
      .sort((a, b) => b.localeCompare(a))[0] ?? project.createdAt

    return {
      id: project.id,
      name: project.name,
      activityAt,
      records: recordRows.map(toRecord),
      findings,
      documents,
      latestRecordChange,
      latestRun: latestRunByProject.get(project.id) ?? null,
      reviews: reviewsByProject.get(project.id) ?? null,
      decisions: decisionsByProject.get(project.id) ?? null,
    }
  })
}
