import { supabase } from '@/lib/supabase'

/** Lightweight select on projects to confirm the schema is applied and reachable. */
export async function checkDatabaseSchema(): Promise<boolean> {
  if (!supabase) {
    return false
  }

  const { error } = await supabase
    .from('projects')
    .select('id', { count: 'exact', head: true })
    .limit(1)

  return error === null
}
