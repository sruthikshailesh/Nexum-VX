import { fail } from '@/lib/api/client'
import { requireSupabase } from '@/lib/supabase'

export interface SearchRecordResult {
  id: string
  refId: string
  title: string
  projectId: string
  projectName: string
}

/**
 * Builds the PostgREST `or` filter for record search.
 *
 * Values are double-quoted and escaped because an unquoted comma or
 * parenthesis inside the query splits the filter into invalid conditions and
 * the whole request fails.
 */
export function buildRecordSearchFilter(query: string): string {
  const escaped = query.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  const pattern = `"%${escaped}%"`
  return `ref_id.ilike.${pattern},title.ilike.${pattern}`
}

export async function searchProjects(
  workspaceId: string,
  query: string,
): Promise<{ id: string; name: string }[]> {
  const q = query.trim()
  if (!q) return []
  const { data, error } = await requireSupabase()
    .from('projects')
    .select('id, name')
    .eq('workspace_id', workspaceId)
    .ilike('name', `%${q}%`)
    .limit(8)

  if (error) fail(error)
  return (data ?? []).map((r) => ({ id: r.id, name: r.name }))
}

export async function searchRecords(
  projectIds: string[],
  projectNames: Map<string, string>,
  query: string,
): Promise<SearchRecordResult[]> {
  const q = query.trim()
  if (!q || projectIds.length === 0) return []

  const { data, error } = await requireSupabase()
    .from('records')
    .select('id, ref_id, title, project_id')
    .in('project_id', projectIds)
    .or(buildRecordSearchFilter(q))
    .limit(8)

  if (error) fail(error)

  return (data ?? [])
    .filter((r) => r.ref_id)
    .map((r) => ({
      id: r.id,
      refId: r.ref_id as string,
      title: r.title,
      projectId: r.project_id,
      projectName: projectNames.get(r.project_id) ?? '',
    }))
}

