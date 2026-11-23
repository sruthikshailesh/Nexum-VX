import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
// Generated copy of shared/engine (single source of truth: `npm run sync:engine`).
// Kept inside supabase/functions so `supabase functions deploy` bundles everything.
import { runRules, RULES_VERSION } from '../_shared/engine/index.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
}

const functionVersion = 'analyze-project'

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

/** Full error detail for the logs only — never sent to the client. */
function logError(scope: string, err: unknown, extra?: Record<string, unknown>) {
  const detail =
    err instanceof Error
      ? { name: err.name, message: err.message, stack: err.stack }
      : { value: typeof err === 'string' ? err : safeStringify(err) }
  console.error(`[${functionVersion}] ${scope}`, { ...extra, error: detail })
}

function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

function errorMessage(err: unknown): string {
  if (!err) return ''
  if (typeof err === 'string') return err
  if (typeof err === 'object' && err !== null) {
    const e = err as { message?: unknown }
    if (typeof e.message === 'string') return e.message
  }
  return ''
}

serve(async (req) => {
  // CORS preflight: no auth, no body parsing.
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405)
  }

  let runId: string | null = null

  try {
    const body = await req.json().catch(() => ({}))
    if (body?.ping === true) {
      return json({ ok: true, rules_version: RULES_VERSION, function: functionVersion })
    }

    const authHeader = req.headers.get('Authorization') ?? ''
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')
    if (!supabaseUrl || !supabaseAnonKey) {
      console.error(`[${functionVersion}] missing runtime configuration`, {
        hasUrl: Boolean(supabaseUrl),
        hasAnonKey: Boolean(supabaseAnonKey),
      })
      return json({ error: 'Function is not configured' }, 500)
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })

    const { data: userData, error: userErr } = await supabase.auth.getUser()
    if (userErr) logError('getUser failed', userErr)
    if (userErr || !userData?.user) {
      return json({ error: 'Unauthorized' }, 401)
    }

    const projectId: unknown = body?.project_id
    if (typeof projectId !== 'string' || projectId.length === 0) {
      return json({ error: 'project_id required' }, 400)
    }

    // confirm read access
    const { data: project, error: projErr } = await supabase
      .from('projects')
      .select('id')
      .eq('id', projectId)
      .maybeSingle()
    if (projErr) logError('project lookup failed', projErr, { projectId })
    if (projErr || !project) return json({ error: 'Forbidden' }, 403)

    // check running runs
    const twoMinAgo = new Date(Date.now() - 2 * 60 * 1000).toISOString()
    const { data: running, error: runningErr } = await supabase
      .from('analysis_runs')
      .select('id, started_at')
      .eq('project_id', projectId)
      .eq('status', 'running')
      .order('started_at', { ascending: false })
      .limit(1)
    if (runningErr) logError('running-run lookup failed', runningErr, { projectId })

    if (running && running.length > 0) {
      const started = running[0].started_at
      if (started && started > twoMinAgo) {
        return json({ error: 'A run is already in progress' }, 409)
      }
      // treat older as stuck
      const { error: staleErr } = await supabase
        .from('analysis_runs')
        .update({ status: 'failed', error: 'Timed out', finished_at: new Date().toISOString() })
        .eq('id', running[0].id)
      if (staleErr) logError('stale run cleanup failed', staleErr, { projectId, runId: running[0].id })
    }

    // insert run
    const { data: runRow, error: runErr } = await supabase
      .from('analysis_runs')
      .insert({ project_id: projectId, status: 'running', rules_version: RULES_VERSION })
      .select('id')
      .single()
    if (runErr || !runRow) {
      logError('failed to start run', runErr, { projectId })
      return json({ error: 'Failed to start run' }, 500)
    }
    runId = runRow.id

    try {
      // load records in pages
      const allRecords: Record<string, unknown>[] = []
      let offset = 0
      const pageSize = 1000
      const cap = 5000
      let capped = false
      while (true) {
        const { data, error } = await supabase
          .from('records')
          .select('ref_id, type, title, body, status, owner, occurred_at, metadata')
          .eq('project_id', projectId)
          .range(offset, offset + pageSize - 1)
        if (error) throw error
        if (!data || data.length === 0) break
        allRecords.push(...data)
        if (allRecords.length >= cap) {
          capped = true
          break
        }
        if (data.length < pageSize) break
        offset += pageSize
      }

      const warnings: string[] = []
      if (capped) warnings.push('Record cap reached (5000); analysis may be incomplete.')

      const engineRecords = allRecords.map((r) => ({
        ref_id: (r.ref_id as string) ?? '',
        type: r.type as string,
        title: (r.title as string) ?? '',
        body: (r.body as string | null) ?? null,
        status: (r.status as string | null) ?? null,
        owner: (r.owner as string | null) ?? null,
        occurred_at: (r.occurred_at as string | null) ?? null,
        metadata: (r.metadata as Record<string, unknown> | null) ?? null,
      }))

      const result = runRules(engineRecords)

      const { data: applyResult, error: applyErr } = await supabase.rpc('apply_analysis', {
        p_project_id: projectId,
        p_run_id: runId,
        p_findings: result.findings,
      })
      if (applyErr) throw applyErr

      return json({
        run_id: runId,
        counts: applyResult,
        warnings: warnings.concat(result.warnings),
        rules_version: RULES_VERSION,
      })
    } catch (err) {
      logError('analysis failed', err, { projectId, runId })
      const failedMessage = errorMessage(err) || 'Analysis failed'
      await supabase
        .from('analysis_runs')
        .update({
          status: 'failed',
          error: failedMessage,
          finished_at: new Date().toISOString(),
        })
        .eq('id', runId)
      return json({ error: 'Analysis failed' }, 500)
    }
  } catch (err) {
    logError('unhandled error', err, { runId })
    return json({ error: 'Analysis failed' }, 500)
  }
})
