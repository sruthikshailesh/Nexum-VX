import { createClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_ANON_KEY
const projectId = process.env.EVAL_PROJECT_ID

if (!url || !key || !projectId) {
  console.log('eval:ai skipped: set SUPABASE_URL, SUPABASE_ANON_KEY, EVAL_PROJECT_ID')
  process.exit(0)
}

const client = createClient(url, key)
const { data, error } = await client.functions.invoke('ai-analyze', { body: { project_id: projectId, mode: 'run' } })
if (error) {
  console.error('eval:ai failed', error)
  process.exit(1)
}
console.log(JSON.stringify(data, null, 2))
console.log('eval:ai done')