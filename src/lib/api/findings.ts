import { fail } from '@/lib/api/client'
import { evidenceStateOrder } from '@/lib/evidence'
import { requireSupabase } from '@/lib/supabase'
import { listProjects } from '@/lib/api/projects'
import type { EvidenceState } from '@/types/database'

export type FindingsByState = Record<EvidenceState, number>

export function emptyFindingsByState(): FindingsByState {
  return { verified: 0, partial: 0, conflicting: 0, unknown: 0 }
}

export async function countFindingsByState(projectId: string): Promise<FindingsByState> {
  const { data, error } = await requireSupabase()
    .from('findings')
    .select('state, resolved_at')
    .eq('project_id', projectId)

  if (error) {
    fail(error)
  }

  const counts = emptyFindingsByState()

  for (const row of data ?? []) {
    if (row.resolved_at) continue
    counts[row.state as EvidenceState] += 1
  }

  return counts
}

export function totalFindings(counts: FindingsByState): number {
  return evidenceStateOrder.reduce((total, state) => total + counts[state], 0)
}

export async function countPendingConflicting(projectId: string): Promise<number> {
  const { count, error } = await requireSupabase()
    .from('findings')
    .select('id', { count: 'exact', head: true })
    .eq('project_id', projectId)
    .eq('state', 'conflicting')
    .eq('review_status', 'pending')
    .is('resolved_at', null)

  if (error) {
    fail(error)
  }

  return count ?? 0
}

export async function workspaceHasPendingConflicts(workspaceId: string): Promise<boolean> {
  const projects = await listProjects(workspaceId)
  for (const project of projects) {
    const n = await countPendingConflicting(project.id)
    if (n > 0) return true
  }
  return false
}

export async function listWorkspaceConflictFlags(
  workspaceIds: string[],
): Promise<Set<string>> {
  const result = new Set<string>()
  await Promise.all(
    workspaceIds.map(async (id) => {
      const has = await workspaceHasPendingConflicts(id)
      if (has) result.add(id)
    }),
  )
  return result
}
