import { fail } from '@/lib/api/client'
import { invalidateCache, PROJECT_CACHE_PREFIX } from '@/lib/api/cache'
import { requireSupabase } from '@/lib/supabase'
import type {
  AnalysisRunRow,
  EvidenceStance,
  EvidenceState,
  FindingRow,
  FindingRecordRow,
  RecordRow,
} from '@/types/database'

export type AnalysisCounts = {
  created: number
  updated: number
  unchanged: number
  resolved: number
  reopened: number
}

export type RunAnalysisResult = {
  run_id: string
  counts: AnalysisCounts
  warnings: string[]
  rules_version: string
}

export async function runAnalysis(projectId: string): Promise<RunAnalysisResult> {
  const client = requireSupabase()
  const { data, error } = await client.functions.invoke('analyze-project', {
    body: { project_id: projectId },
  })

  if (error) {
    const msg = error.message ?? String(error)
    if (msg.includes('Failed to fetch') || msg.includes('NetworkError') || msg.includes('not found')) {
      throw new Error('The analysis service is not deployed yet. Deploy with: supabase functions deploy analyze-project')
    }
    throw new Error(msg)
  }

  // handle function not deployed (non-2xx) sometimes returns error in data
  if (data && typeof data === 'object' && 'error' in data) {
    const msg = String((data as { error: unknown }).error)
    if (msg.toLowerCase().includes('not found') || msg.toLowerCase().includes('failed to fetch')) {
      throw new Error('The analysis service is not deployed yet. Deploy with: supabase functions deploy analyze-project')
    }
    throw new Error(msg)
  }

  // Analysis rewrites findings and runs, so cached project data is now stale.
  invalidateCache(PROJECT_CACHE_PREFIX)

  return data as RunAnalysisResult
}

export async function pingAnalysis(): Promise<boolean> {
  const client = requireSupabase()
  const { data, error } = await client.functions.invoke('analyze-project', {
    body: { ping: true },
  })
  if (error) return false
  return !!(data && (data as { ok?: boolean }).ok)
}

export async function getLatestRun(projectId: string): Promise<AnalysisRunRow | null> {
  const { data, error } = await requireSupabase()
    .from('analysis_runs')
    .select('*')
    .eq('project_id', projectId)
    .order('started_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) fail(error)
  return (data as AnalysisRunRow | null) ?? null
}

export type FindingListItem = FindingRow & {
  evidence?: Array<FindingRecordRow & { record?: RecordRow | null }>
}

export async function listFindings(
  projectId: string,
  opts: { state?: string; type?: string; review?: string; includeResolved?: boolean } = {},
): Promise<FindingRow[]> {
  let query = requireSupabase().from('findings').select('*').eq('project_id', projectId)

  if (!opts.includeResolved) {
    query = query.is('resolved_at', null)
  }
  if (opts.state) query = query.eq('state', opts.state as never)
  if (opts.type) query = query.eq('type', opts.type as never)
  if (opts.review) query = query.eq('review_status', opts.review as never)

  const { data, error } = await query.order('created_at', { ascending: false })
  if (error) fail(error)
  return (data ?? []) as FindingRow[]
}

export async function getFinding(id: string): Promise<FindingListItem | null> {
  const client = requireSupabase()
  const { data: finding, error } = await client.from('findings').select('*').eq('id', id).maybeSingle()
  if (error) fail(error)
  if (!finding) return null

  const { data: fr, error: frErr } = await client
    .from('finding_records')
    .select('*, records(*)')
    .eq('finding_id', id)
  if (frErr) fail(frErr)

  return {
    ...(finding as FindingRow),
    evidence: (fr ?? []).map((row: unknown) => {
      const r = row as Record<string, unknown>
      return {
        ...(r as FindingRecordRow),
        record: (r.records as RecordRow | null) ?? null,
      }
    }),
  }
}

export async function findingCounts(projectId: string): Promise<{
  total: number
  byState: Record<string, number>
  openConflicts: number
}> {
  const { data, error } = await requireSupabase()
    .from('findings')
    .select('state, review_status, resolved_at')
    .eq('project_id', projectId)

  if (error) fail(error)

  const byState: Record<string, number> = { verified: 0, partial: 0, conflicting: 0, unknown: 0 }
  let total = 0
  let openConflicts = 0
  for (const row of data ?? []) {
    if (row.resolved_at) continue
    total += 1
    byState[row.state] = (byState[row.state] ?? 0) + 1
    if (row.state === 'conflicting' && row.review_status === 'pending') openConflicts += 1
  }
  return { total, byState, openConflicts }
}

export interface FindingEvidenceNode {
  findingId: string
  label: string
  refId: string
  excerpt: string | null
  stance: EvidenceStance
  position: number
}

export interface FindingWithEvidence {
  finding: FindingRow
  evidence: FindingEvidenceNode[]
}

interface EvidenceJoinRow {
  finding_id: string
  stance: EvidenceStance
  label: string | null
  excerpt: string | null
  position: number
  records: { ref_id: string | null } | { ref_id: string | null }[] | null
}

function joinedRefId(value: EvidenceJoinRow['records']): string | null {
  if (!value) {
    return null
  }

  if (Array.isArray(value)) {
    return value[0]?.ref_id ?? null
  }

  return value.ref_id
}

/** Open findings with their evidence trail, in two queries (no N+1). */
export async function listFindingsWithEvidence(
  projectId: string,
  opts: { state?: string; type?: string; review?: string; includeResolved?: boolean } = {},
): Promise<FindingWithEvidence[]> {
  const findings = await listFindings(projectId, opts)

  if (findings.length === 0) {
    return []
  }

  const { data, error } = await requireSupabase()
    .from('finding_records')
    .select('finding_id, stance, label, excerpt, position, records(ref_id)')
    .in(
      'finding_id',
      findings.map((finding) => finding.id),
    )
    .order('position', { ascending: true })

  if (error) {
    fail(error)
  }

  const nodesByFinding = new Map<string, FindingEvidenceNode[]>()

  for (const row of (data ?? []) as unknown as EvidenceJoinRow[]) {
    const refId = joinedRefId(row.records)

    if (!refId) {
      continue
    }

    const nodes = nodesByFinding.get(row.finding_id) ?? []
    nodes.push({
      findingId: row.finding_id,
      label: row.label ?? 'MENTIONS',
      refId,
      excerpt: row.excerpt,
      stance: row.stance,
      position: row.position,
    })
    nodesByFinding.set(row.finding_id, nodes)
  }

  return findings.map((finding) => ({
    finding,
    evidence: nodesByFinding.get(finding.id) ?? [],
  }))
}

const STATE_SEVERITY: Record<EvidenceState, number> = {
  conflicting: 3,
  unknown: 2,
  partial: 1,
  verified: 0,
}

/**
 * Worst open finding state per record ref, used for the Records table dot.
 * Two queries: the open findings, then their evidence links.
 */
export async function listRecordFindingStates(
  projectId: string,
): Promise<Record<string, EvidenceState>> {
  const findings = await listFindings(projectId)

  if (findings.length === 0) {
    return {}
  }

  const stateById = new Map(findings.map((finding) => [finding.id, finding.state]))

  const { data, error } = await requireSupabase()
    .from('finding_records')
    .select('finding_id, records(ref_id)')
    .in('finding_id', [...stateById.keys()])

  if (error) {
    fail(error)
  }

  const worst: Record<string, EvidenceState> = {}

  for (const row of (data ?? []) as unknown as Array<{
    finding_id: string
    records: { ref_id: string | null } | { ref_id: string | null }[] | null
  }>) {
    const refId = joinedRefId(row.records)
    const state = stateById.get(row.finding_id)

    if (!refId || !state) {
      continue
    }

    const current = worst[refId]

    if (!current || STATE_SEVERITY[state] > STATE_SEVERITY[current]) {
      worst[refId] = state
    }
  }

  return worst
}

export interface FindingRelation {
  a: string
  b: string
  /** The finding's state, used for the dotted edge colour. */
  state: EvidenceState
  findingId: string
  findingTitle: string
}

export interface MapFindingData {
  /** Worst open finding state per record ref, for the node ring. */
  states: Record<string, EvidenceState>
  /** Pairs of records that share a non-resolved finding's evidence. */
  relations: FindingRelation[]
  /** Every other ref a record is related to through findings. */
  relatedByRef: Record<string, string[]>
}

/**
 * Finding-derived map data in two queries: the open findings, then their
 * evidence links. Finding relations are separate from the engine's edge set and
 * never change the reference/blocked_by count.
 */
export async function listMapFindings(projectId: string): Promise<MapFindingData> {
  const findings = await listFindings(projectId)

  if (findings.length === 0) {
    return { states: {}, relations: [], relatedByRef: {} }
  }

  const byId = new Map(findings.map((finding) => [finding.id, finding]))

  const { data, error } = await requireSupabase()
    .from('finding_records')
    .select('finding_id, records(ref_id)')
    .in('finding_id', [...byId.keys()])

  if (error) {
    fail(error)
  }

  const refsByFinding = new Map<string, Set<string>>()
  const states: Record<string, EvidenceState> = {}

  for (const row of (data ?? []) as unknown as Array<{
    finding_id: string
    records: { ref_id: string | null } | { ref_id: string | null }[] | null
  }>) {
    const refId = joinedRefId(row.records)
    const finding = byId.get(row.finding_id)

    if (!refId || !finding) {
      continue
    }

    const set = refsByFinding.get(row.finding_id) ?? new Set<string>()
    set.add(refId)
    refsByFinding.set(row.finding_id, set)

    const current = states[refId]
    if (!current || STATE_SEVERITY[finding.state] > STATE_SEVERITY[current]) {
      states[refId] = finding.state
    }
  }

  const relationByKey = new Map<string, FindingRelation>()
  const related = new Map<string, Set<string>>()

  const link = (from: string, to: string) => {
    const set = related.get(from) ?? new Set<string>()
    set.add(to)
    related.set(from, set)
  }

  for (const [findingId, refs] of refsByFinding) {
    const finding = byId.get(findingId)
    if (!finding) continue

    const sorted = [...refs].sort()

    for (let i = 0; i < sorted.length; i += 1) {
      for (let j = i + 1; j < sorted.length; j += 1) {
        const a = sorted[i]
        const b = sorted[j]
        const key = `${a}|${b}`
        const existing = relationByKey.get(key)

        if (!existing || STATE_SEVERITY[finding.state] > STATE_SEVERITY[existing.state]) {
          relationByKey.set(key, {
            a,
            b,
            state: finding.state,
            findingId,
            findingTitle: finding.title,
          })
        }

        link(a, b)
        link(b, a)
      }
    }
  }

  const relatedByRef: Record<string, string[]> = {}
  for (const [ref, refs] of related) {
    relatedByRef[ref] = [...refs].sort()
  }

  return {
    states,
    relations: [...relationByKey.values()].sort((left, right) =>
      `${left.a}|${left.b}`.localeCompare(`${right.a}|${right.b}`),
    ),
    relatedByRef,
  }
}

export async function findingsForRecord(projectId: string, refId: string): Promise<FindingRow[]> {
  // resolve record id
  const { data: rec } = await requireSupabase()
    .from('records')
    .select('id')
    .eq('project_id', projectId)
    .eq('ref_id', refId)
    .maybeSingle()
  if (!rec) return []

  const { data: fr } = await requireSupabase()
    .from('finding_records')
    .select('finding_id')
    .eq('record_id', rec.id)
  const ids = (fr ?? []).map((r: unknown) => (r as { finding_id: string }).finding_id)
  if (ids.length === 0) return []

  const { data, error } = await requireSupabase()
    .from('findings')
    .select('*')
    .in('id', ids)
    .is('resolved_at', null)
  if (error) fail(error)
  return (data ?? []) as FindingRow[]
}