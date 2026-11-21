import { fail } from '@/lib/api/client'
import { requireSupabase } from '@/lib/supabase'
import type { ProjectRow } from '@/types/database'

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

export async function deleteProject(projectId: string): Promise<void> {
  const { error } = await requireSupabase().from('projects').delete().eq('id', projectId)

  if (error) {
    fail(error)
  }
}
