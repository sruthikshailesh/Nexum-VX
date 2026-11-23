import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import * as AI from '../_shared/engine/ai/index.ts'
import { buildGraph } from '../_shared/engine/graph.ts'
import { complete, providerConfigured, modelFast, modelStrong, modelsAvailable } from './provider.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
}

const MAX_RECORDS = 60
const MAX_CLAIMS_PER_RECORD = 8
const MAX_CALLS = 120
const CONCURRENCY = 3
const MAX_TEXT = 6000
const TOKEN_BUDGET = 200000
const PROMPT_VERSION = '1'

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}

function logError(scope: string, err: unknown, extra?: Record<string, unknown>) {
  const detail = err instanceof Error ? { name: err.name, message: err.message, stack: err.stack } : { value: String(err) }
  console.error(`[ai-analyze] ${scope}`, { ...extra, error: detail })
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  try {
    const body = await req.json().catch(() => ({}))
    if (body?.ping === true) {
      const mc = await modelsAvailable()
      const mf = modelFast()
      const ms = modelStrong()
      return json({
        ok: true,
        provider_configured: providerConfigured(),
        model_fast: mf,
        model_strong: ms,
        models_contain_fast: mc.models.includes(mf),
        models_contain_strong: mc.models.includes(ms),
      })
    }

    const authHeader = req.headers.get('Authorization') ?? ''
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')
    if (!supabaseUrl || !supabaseAnonKey) return json({ error: 'Function is not configured' }, 500)

    const supabase = createClient(supabaseUrl, supabaseAnonKey, { global: { headers: { Authorization: authHeader } } })
    const { data: userData, error: userErr } = await supabase.auth.getUser()
    if (userErr || !userData?.user) return json({ error: 'Unauthorized' }, 401)

    const projectId = body?.project_id
    if (typeof projectId !== 'string' || !projectId) return json({ error: 'project_id required' }, 400)
    const mode = body?.mode === 'estimate' ? 'estimate' : 'run'

    const { data: project, error: projErr } = await supabase.from('projects').select('id').eq('id', projectId).maybeSingle()
    if (projErr || !project) return json({ error: 'Forbidden' }, 403)

    // load records
    const { data: records, error: recErr } = await supabase
      .from('records')
      .select('id, ref_id, type, title, body, status, owner, occurred_at, metadata')
      .eq('project_id', projectId)
      .limit(MAX_RECORDS)
    if (recErr) { logError('load records', recErr); return json({ error: 'Failed to load records' }, 500) }

    const allowedTypes = new Set(['document', 'meeting', 'issue', 'task', 'pr', 'commit'])

    // redact + truncate
    let redactions = 0
    const warnings: string[] = []
    const processedRecords = (records ?? []).map((r: Record<string, unknown>) => {
      const rawText = `${r.title ?? ''}\n${r.body ?? ''}`
      const red = AI.redactSecrets(rawText)
      redactions += red.count
      let text = red.text
      let truncated = false
      if (text.length > MAX_TEXT) { text = text.slice(0, MAX_TEXT); truncated = true; warnings.push(`Record ${r.ref_id} truncated to ${MAX_TEXT} chars.`) }
      return { ...r, _text: text, _truncated: truncated }
    })

    const eligible = processedRecords.filter((r) => allowedTypes.has(String(r.type)))

    // estimate cache hits
    let cacheHits = 0
    for (const r of eligible) {
      const h = AI.contentHash({ type: String(r.type), title: String(r.title ?? ''), body: r.body as string | null })
      const { data: cached } = await supabase
        .from('ai_extractions')
        .select('id')
        .eq('record_id', r.id)
        .eq('content_hash', h)
        .eq('prompt_version', PROMPT_VERSION)
        .eq('model', modelFast())
        .maybeSingle()
      if (cached) cacheHits++
    }

    const estimatedCalls = eligible.length - cacheHits // extraction calls; matching calls estimated roughly
    if (mode === 'estimate') {
      return json({
        records_to_process: eligible.length,
        cache_hits: cacheHits,
        estimated_calls: estimatedCalls + eligible.length * 2,
        redactions,
        warnings,
      })
    }

    // RUN mode
    if (!providerConfigured()) return json({ error: 'AI provider not configured. Set AI_API_KEY and AI_BASE_URL.' }, 503)

    const mf = modelFast()
    const ms = modelStrong()
    let calls = 0
    let promptTokens = 0
    let completionTokens = 0
    let claimsCreated = 0
    let claimsRejected = 0
    let assessmentsRejected = 0
    let budgetExceeded = false

    // graph for candidates
    const engineRecords = eligible.map((r) => ({
      ref_id: String(r.ref_id ?? ''),
      type: String(r.type),
      title: String(r.title ?? ''),
      body: (r.body as string | null) ?? null,
      status: (r.status as string | null) ?? null,
      owner: (r.owner as string | null) ?? null,
      occurred_at: (r.occurred_at as string | null) ?? null,
      metadata: (r.metadata as Record<string, unknown> | null) ?? null,
    }))
    const graph = buildGraph(engineRecords as unknown as Parameters<typeof buildGraph>[0])

    // process records with concurrency
    const claimsByRecord: Map<string, { claim: AI.Claim; record: typeof eligible[number] }[]> = new Map()

    async function processRecord(r: typeof eligible[number]) {
      if (calls >= MAX_CALLS) { budgetExceeded = true; return }
      if (promptTokens > TOKEN_BUDGET) { budgetExceeded = true; return }
      const h = AI.contentHash({ type: String(r.type), title: String(r.title ?? ''), body: r.body as string | null })
      // check cache
      const { data: cached } = await supabase
        .from('ai_extractions')
        .select('result, prompt_tokens, completion_tokens')
        .eq('record_id', r.id)
        .eq('content_hash', h)
        .eq('prompt_version', PROMPT_VERSION)
        .eq('model', mf)
        .maybeSingle()

      let extracted: { claims: unknown[] }
      if (cached) {
        extracted = (cached.result as { claims: unknown[] }) ?? { claims: [] }
      } else {
        // call model
        const msgs = AI.extractionMessages({
          ref_id: String(r.ref_id ?? ''),
          type: String(r.type),
          title: String(r.title ?? ''),
          body: (r.body as string | null) ?? null,
          status: (r.status as string | null) ?? null,
          owner: (r.owner as string | null) ?? null,
          occurred_at: (r.occurred_at as string | null) ?? null,
          metadata: (r.metadata as Record<string, unknown> | null) ?? null,
        } as unknown as Parameters<typeof AI.extractionMessages>[0])
        // redact messages
        const redactedMsgs = msgs.map((m) => ({ ...m, content: AI.redactSecrets(m.content).text }))
        calls++
        let resp
        try {
          resp = await complete(redactedMsgs, { model: mf, maxTokens: 1200 })
        } catch (e) {
          logError('complete failed', e)
          warnings.push('Model call failed for a record.')
          return
        }
        promptTokens += resp.usage?.prompt_tokens ?? 0
        completionTokens += resp.usage?.completion_tokens ?? 0
        const parsed = AI.parseJsonTolerant(resp.text)
        extracted = (parsed && typeof parsed === 'object') ? (parsed as { claims: unknown[] }) : { claims: [] }
        // cache
        await supabase.from('ai_extractions').upsert({
          record_id: r.id,
          content_hash: h,
          prompt_version: PROMPT_VERSION,
          model: mf,
          result: extracted,
          prompt_tokens: resp.usage?.prompt_tokens ?? 0,
          completion_tokens: resp.usage?.completion_tokens ?? 0,
        }, { onConflict: 'record_id,content_hash,prompt_version,model' })
      }

      // validate claims
      const recordText = `${r.title ?? ''}\n${r.body ?? ''}`
      const validated: AI.ValidatedClaim[] = []
      for (const raw of (extracted?.claims ?? [])) {
        const v = AI.validateClaim(raw, recordText)
        if (v) validated.push(v)
        else claimsRejected++
      }
      // cap by confidence
      validated.sort((a, b) => b.confidence - a.confidence)
      const capped = validated.slice(0, MAX_CLAIMS_PER_RECORD)

      // mark old claims inactive
      await supabase.from('claims').update({ active: false }).eq('source_record_id', r.id).eq('active', true)

      // insert claims
      const insertedClaims: { id: string; claim: AI.ValidatedClaim }[] = []
      for (const v of capped) {
        const { data: crow } = await supabase.from('claims').insert({
          project_id: projectId,
          source_record_id: r.id,
          statement: v.statement,
          kind: v.kind,
          subject: v.subject,
          assertion: v.assertion,
          excerpt: v.excerpt,
          origin: 'ai',
          confidence: v.confidence,
          content_hash: h,
          active: true,
          state: 'unknown',
          reasoning: [],
          caveats: [],
        }).select('id').single()
        if (crow) {
          insertedClaims.push({ id: crow.id, claim: v })
          claimsCreated++
        }
      }

      claimsByRecord.set(String(r.id), insertedClaims.map((ic) => ({
        claim: { ...ic.claim, source_ref: String(r.ref_id) } as AI.Claim,
        record: r,
      })))
      // store claim ids mapping for evidence step (use insertedClaims)
      ;(r as Record<string, unknown>)._claimIds = insertedClaims.map((ic) => ic.id)
      ;(r as Record<string, unknown>)._validated = capped
    }

    // run with concurrency
    const queue = [...eligible]
    const workers: Promise<void>[] = []
    for (let i = 0; i < CONCURRENCY; i++) {
      workers.push((async () => {
        while (queue.length) {
          const r = queue.shift()
          if (!r) break
          if (budgetExceeded) continue
          await processRecord(r)
        }
      })())
    }
    await Promise.all(workers)

    // evidence matching: for each claim, candidates + call
    const allClaims: { id: string; claim: AI.ValidatedClaim; sourceRef: string; sourceRecord: typeof eligible[number] }[] = []
    for (const r of eligible) {
      const ids = (r as Record<string, unknown>)._claimIds as string[] | undefined
      const vals = (r as Record<string, unknown>)._validated as AI.ValidatedClaim[] | undefined
      if (!ids || !vals) continue
      ids.forEach((id, idx) => {
        allClaims.push({ id, claim: vals[idx], sourceRef: String(r.ref_id), sourceRecord: r })
      })
    }

    for (const c of allClaims) {
      if (calls >= MAX_CALLS) { budgetExceeded = true; break }
      const srcEngine = engineRecords.find((er) => er.ref_id === c.sourceRef)
      if (!srcEngine) continue
      const cands = AI.candidateRecords(c.claim.subject, c.sourceRef, engineRecords as unknown as Parameters<typeof AI.candidateRecords>[2], graph)
      if (cands.length === 0) {
        // still add own source as supports
        await supabase.from('evidence').insert({ claim_id: c.id, record_id: c.sourceRecord.id, stance: 'supports', excerpt: c.claim.excerpt, reason: 'source' })
        // compute state with only source evidence
        const evRows = [{ ref_id: c.sourceRef, stance: 'supports' as const, excerpt: c.claim.excerpt }]
        const byRef = new Map(engineRecords.map((er) => [er.ref_id, er as unknown as AI.EngineRecord]))
        const res = AI.computeClaimState({ ...c.claim, source_ref: c.sourceRef } as AI.Claim, srcEngine as unknown as AI.EngineRecord, evRows as AI.EvidenceRow[], byRef as Map<string, AI.EngineRecord>)
        await supabase.from('claims').update({ state: res.state, reasoning: res.reasoning, caveats: res.caveats }).eq('id', c.id)
        continue
      }

      // build candidate text
      const candidateInputs = cands.map((cr) => ({ ref_id: cr.ref_id, text: `${cr.title}\n${cr.body ?? ''}` }))
      const msgs = AI.matchingMessages(c.claim.statement, c.claim.excerpt, candidateInputs)
      const redactedMsgs = msgs.map((m) => ({ ...m, content: AI.redactSecrets(m.content).text }))
      calls++
      let resp
      try {
        resp = await complete(redactedMsgs, { model: mf, maxTokens: 1200 })
      } catch (e) {
        logError('complete failed', e)
        warnings.push('Model call failed for evidence matching.')
        continue
      }
      promptTokens += resp.usage?.prompt_tokens ?? 0
      completionTokens += resp.usage?.completion_tokens ?? 0
      const parsed = AI.parseJsonTolerant(resp.text) as { assessments?: unknown[] } | null
      const assessments = parsed?.assessments ?? []

      // validate assessments
      const validAssessments: { ref_id: string; stance: AI.EvidenceStance; excerpt: string; reason: string }[] = []
      for (const a of assessments) {
        const cand = cands.find((cr) => cr.ref_id === (a as { ref_id?: string })?.ref_id)
        if (!cand) { assessmentsRejected++; continue }
        const candText = `${cand.title}\n${cand.body ?? ''}`
        const v = AI.validateAssessment(a, candText, cand.ref_id)
        if (!v) { assessmentsRejected++; continue }
        if (v.rejected) assessmentsRejected++
        validAssessments.push({ ref_id: v.ref_id, stance: v.stance, excerpt: v.excerpt, reason: v.reason })
      }

      // store evidence rows
      // own source as supports
      await supabase.from('evidence').insert({ claim_id: c.id, record_id: c.sourceRecord.id, stance: 'supports', excerpt: c.claim.excerpt, reason: 'source' })
      const evRows: AI.EvidenceRow[] = [{ ref_id: c.sourceRef, stance: 'supports', excerpt: c.claim.excerpt }]
      for (const a of validAssessments) {
        const recRow = eligible.find((r) => String(r.ref_id) === a.ref_id)
        if (!recRow) continue
        await supabase.from('evidence').insert({ claim_id: c.id, record_id: recRow.id, stance: a.stance, excerpt: a.excerpt || null, reason: a.reason })
        evRows.push({ ref_id: a.ref_id, stance: a.stance, excerpt: a.excerpt })
      }

      const byRef = new Map(engineRecords.map((er) => [er.ref_id, er as unknown as AI.EngineRecord]))
      const res = AI.computeClaimState({ ...c.claim, source_ref: c.sourceRef } as AI.Claim, srcEngine as unknown as AI.EngineRecord, evRows, byRef as Map<string, AI.EngineRecord>)
      await supabase.from('claims').update({ state: res.state, reasoning: res.reasoning, caveats: res.caveats }).eq('id', c.id)
    }

    // AI-assisted findings: conflicting claims only, dedupe against rules findings
    // load rules findings
    const { data: existingFindings } = await supabase.from('findings').select('id, fingerprint, origin, evidence_hash').eq('project_id', projectId).is('resolved_at', null)
    const rulesFindings = (existingFindings ?? []).filter((f: Record<string, unknown>) => f.origin === 'rules')

    const aiFindings: unknown[] = []
    for (const c of allClaims) {
      // need state; reload claim
      const { data: claimRow } = await supabase.from('claims').select('id, state, subject, statement, excerpt, source_record_id').eq('id', c.id).maybeSingle()
      if (!claimRow || claimRow.state !== 'conflicting') continue
      // source ref
      const srcRef = c.sourceRef
      // contradicting refs from evidence
      const { data: evRows } = await supabase.from('evidence').select('record_id, stance, excerpt, records(ref_id)').eq('claim_id', c.id)
      const contradictingRefs = (evRows ?? []).filter((e: Record<string, unknown>) => e.stance === 'contradicts').map((e: Record<string, unknown>) => {
        const r = e.records as { ref_id?: string } | { ref_id?: string }[] | null
        const ref = Array.isArray(r) ? r[0]?.ref_id : r?.ref_id
        return ref
      }).filter(Boolean) as string[]
      const anchors = [srcRef, ...contradictingRefs].sort()
      const fingerprint = `ai.claim_conflict|${anchors.join(',')}|${claimRow.subject}`

      // dedupe: skip if a rules finding has anchor == source ref AND shares subject token
      let skip = false
      for (const rf of rulesFindings) {
        const rfp = String(rf.fingerprint ?? '')
        const parts = rfp.split('|')
        const anchorPart = parts[1] ?? ''
        if (anchorPart.split(',').includes(srcRef)) {
          // token match subject
          const subjectTokens = String(claimRow.subject).toLowerCase().split(/\s+/)
          if (subjectTokens.some((t) => rfp.toLowerCase().includes(t) || (rf as Record<string, unknown>).title?.toString().toLowerCase().includes(t))) {
            skip = true
            break
          }
        }
      }
      if (skip) continue

      const sourceType = c.sourceRecord.type
      const ruleType = sourceType === 'document' ? 'outdated_doc' : 'other'
      // evidence trail
      const evTrail = (evRows ?? []).map((e: Record<string, unknown>, i: number) => {
        const r = e.records as { ref_id?: string } | { ref_id?: string }[] | null
        const ref = Array.isArray(r) ? r[0]?.ref_id : r?.ref_id
        return {
          ref_id: ref,
          label: 'MENTIONS',
          stance: e.stance,
          excerpt: e.excerpt,
          position: i,
        }
      })

      aiFindings.push({
        rule_id: 'ai.claim_conflict',
        type: ruleType,
        state: 'conflicting',
        title: `Possible conflict: ${claimRow.statement}`,
        summary: `AI-assisted conflict on ${claimRow.subject}.`,
        recommended_action: 'Verify the quoted evidence and resolve the conflict.',
        subject: claimRow.subject,
        fingerprint,
        evidence_hash: '',
        reasoning: ['AI-assisted: verify the quoted evidence.'],
        open_questions: [],
        caveats: ['AI-assisted: verify the quoted evidence.'],
        evidence: evTrail,
      })
    }

    // apply analysis origin ai
    if (aiFindings.length > 0) {
      await supabase.rpc('apply_analysis', {
        p_project_id: projectId,
        p_run_id: null,
        p_findings: aiFindings,
        p_origin: 'ai',
      })
    }

    // update run? create ai_runs row
    await supabase.from('ai_runs').insert({
      project_id: projectId,
      status: budgetExceeded ? 'partial' : 'succeeded',
      model_fast: mf,
      model_strong: ms,
      records_processed: eligible.length,
      cache_hits: cacheHits,
      claims_created: claimsCreated,
      claims_rejected: claimsRejected,
      assessments_rejected: assessmentsRejected,
      calls,
      prompt_tokens: promptTokens,
      completion_tokens: completionTokens,
      redactions,
      warnings,
      finished_at: new Date().toISOString(),
    })

    return json({
      run_id: null,
      summary: {
        records_processed: eligible.length,
        cache_hits: cacheHits,
        claims_created: claimsCreated,
        claims_rejected: claimsRejected,
        assessments_rejected: assessmentsRejected,
        calls,
        prompt_tokens: promptTokens,
        completion_tokens: completionTokens,
        redactions,
        warnings,
      },
      status: budgetExceeded ? 'partial' : 'succeeded',
    })
  } catch (err) {
    logError('unhandled', err)
    return json({ error: 'AI analysis failed' }, 500)
  }
})