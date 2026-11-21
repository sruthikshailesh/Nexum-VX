import { fail } from '@/lib/api/client'
import { requireSupabase } from '@/lib/supabase'
import type { WorkspaceRow } from '@/types/database'

export const DEFAULT_WORKSPACE_NAME = 'My Workspace'

const WORKSPACE_COLUMNS = 'id, owner_id, name, created_at'

export async function getWorkspace(): Promise<WorkspaceRow | null> {
  const { data, error } = await requireSupabase()
    .from('workspaces')
    .select(WORKSPACE_COLUMNS)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()

  if (error) {
    fail(error)
  }

  return data
}

async function createOrGetWorkspace(): Promise<WorkspaceRow> {
  const existing = await getWorkspace()

  if (existing) {
    return existing
  }

  const { data, error } = await requireSupabase()
    .from('workspaces')
    .insert({ name: DEFAULT_WORKSPACE_NAME })
    .select(WORKSPACE_COLUMNS)
    .single()

  if (error) {
    // Two tabs (or a double-invoked effect) can both see "no workspace". The
    // unique index on owner_id lets one win; the other reads the winner.
    if (error.code === '23505') {
      const raced = await getWorkspace()

      if (raced) {
        return raced
      }
    }

    fail(error)
  }

  return data
}

let inflight: Promise<WorkspaceRow> | null = null

/** Returns the signed-in user's workspace, creating "My Workspace" on first login. */
export function ensureWorkspace(): Promise<WorkspaceRow> {
  if (!inflight) {
    inflight = createOrGetWorkspace().finally(() => {
      inflight = null
    })
  }

  return inflight
}
