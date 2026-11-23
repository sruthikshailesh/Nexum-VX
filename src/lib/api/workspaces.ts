import { fail } from '@/lib/api/client'
import { requireSupabase } from '@/lib/supabase'
import type { ProfileRow, ProfileUpdate, WorkspaceRow, WorkspaceInsert, WorkspaceUpdate } from '@/types/database'

export const DEFAULT_WORKSPACE_NAME = 'My Workspace'

const WORKSPACE_COLUMNS = 'id, owner_id, name, kind, slug, created_at, updated_at'
const PROFILE_COLUMNS = 'id, display_name, handle, avatar_url, github_username, created_at'

export async function listWorkspaces(): Promise<WorkspaceRow[]> {
  const { data, error } = await requireSupabase()
    .from('workspaces')
    .select(WORKSPACE_COLUMNS)
    .order('created_at', { ascending: true })

  if (error) {
    fail(error)
  }

  return data ?? []
}

export async function getWorkspace(id: string): Promise<WorkspaceRow | null> {
  const { data, error } = await requireSupabase()
    .from('workspaces')
    .select(WORKSPACE_COLUMNS)
    .eq('id', id)
    .maybeSingle()

  if (error) {
    fail(error)
  }

  return data
}

export async function getWorkspaceByOwner(): Promise<WorkspaceRow | null> {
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
  const existing = await getWorkspaceByOwner()

  if (existing) {
    return existing
  }

  const { data, error } = await requireSupabase()
    .from('workspaces')
    .insert({ name: DEFAULT_WORKSPACE_NAME })
    .select(WORKSPACE_COLUMNS)
    .single()

  if (error) {
    if (error.code === '23505') {
      const raced = await getWorkspaceByOwner()
      if (raced) {
        return raced
      }
    }
    fail(error)
  }

  return data
}

let inflight: Promise<WorkspaceRow> | null = null

/** Returns the signed-in user's first workspace, creating "My Workspace" on first login. */
export function ensureWorkspace(): Promise<WorkspaceRow> {
  if (!inflight) {
    inflight = createOrGetWorkspace().finally(() => {
      inflight = null
    })
  }

  return inflight
}

export async function createWorkspace(input: {
  name: string
  kind: 'personal' | 'team'
}): Promise<WorkspaceRow> {
  const { data: user } = await requireSupabase().auth.getUser()
  const ownerId = user.user?.id
  if (!ownerId) {
    throw new Error('Not signed in')
  }

  const name = input.name.trim()
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

  const { data, error } = await requireSupabase()
    .from('workspaces')
    .insert({
      owner_id: ownerId,
      name,
      kind: input.kind,
      slug: slug || null,
    } as WorkspaceInsert)
    .select(WORKSPACE_COLUMNS)
    .single()

  if (error) {
    fail(error)
  }

  return data
}

export async function updateWorkspace(
  id: string,
  input: Partial<Pick<WorkspaceUpdate, 'name' | 'kind' | 'slug'>>,
): Promise<WorkspaceRow> {
  const payload: WorkspaceUpdate = { ...input, updated_at: new Date().toISOString() }
  const { data, error } = await requireSupabase()
    .from('workspaces')
    .update(payload)
    .eq('id', id)
    .select(WORKSPACE_COLUMNS)
    .single()

  if (error) {
    fail(error)
  }

  return data
}

export async function deleteWorkspace(id: string): Promise<void> {
  const { error } = await requireSupabase().from('workspaces').delete().eq('id', id)

  if (error) {
    fail(error)
  }
}

// ---------------------------------------------------------------------------
// profiles
// ---------------------------------------------------------------------------
export async function getProfile(userId: string): Promise<ProfileRow | null> {
  const { data, error } = await requireSupabase()
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('id', userId)
    .maybeSingle()

  if (error) {
    fail(error)
  }

  return data
}

export async function updateProfile(
  userId: string,
  input: ProfileUpdate,
): Promise<ProfileRow> {
  const { data, error } = await requireSupabase()
    .from('profiles')
    .update(input)
    .eq('id', userId)
    .select(PROFILE_COLUMNS)
    .single()

  if (error) {
    fail(error)
  }

  return data
}

export async function checkHandleAvailable(handle: string, excludeUserId?: string): Promise<boolean> {
  let query = requireSupabase()
    .from('profiles')
    .select('id', { count: 'exact', head: true })
    .eq('handle', handle)

  if (excludeUserId) {
    query = query.neq('id', excludeUserId)
  }

  const { count, error } = await query

  if (error) {
    fail(error)
  }

  return (count ?? 0) === 0
}
