import { fail } from '@/lib/api/client'
import { evidenceStateOrder } from '@/lib/evidence'
import { requireSupabase } from '@/lib/supabase'
import type { EvidenceState } from '@/types/database'

export type FindingsByState = Record<EvidenceState, number>

export function emptyFindingsByState(): FindingsByState {
  return { verified: 0, partial: 0, conflicting: 0, unknown: 0 }
}

export async function countFindingsByState(projectId: string): Promise<FindingsByState> {
  const { data, error } = await requireSupabase()
    .from('findings')
    .select('state')
    .eq('project_id', projectId)

  if (error) {
    fail(error)
  }

  const counts = emptyFindingsByState()

  for (const row of data) {
    counts[row.state] += 1
  }

  return counts
}

export function totalFindings(counts: FindingsByState): number {
  return evidenceStateOrder.reduce((total, state) => total + counts[state], 0)
}
