import { fail } from '@/lib/api/client'
import { requireSupabase } from '@/lib/supabase'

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
