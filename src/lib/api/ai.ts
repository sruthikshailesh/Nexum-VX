import { fail } from '@/lib/api/client'
import { invalidateCache, PROJECT_CACHE_PREFIX } from '@/lib/api/cache'
import { requireSupabase } from '@/lib/supabase'

export type AiEstimate = {
  records_to_process: number
  cache_hits: number
  estimated_calls: number
  redactions: number
  warnings: string[]
}

export type AiRunResult = {
  run_id: string
  summary: {
    records_processed: number
    cache_hits: number
    claims_created: number
    claims_rejected: number
    assessments_rejected: number
    calls: number
    prompt_tokens: number
    completion_tokens: number
    redactions: number
    warnings: string[]
  }
  status: string
}

export async function pingAi(): Promise<{ ok: boolean; provider_configured: boolean; model_fast?: string; model_strong?: string }> {
  const client = requireSupabase()
  const { data, error } = await client.functions.invoke('ai-analyze', { body: { ping: true } })
  if (error) return { ok: false, provider_configured: false }
  return (data ?? { ok: false, provider_configured: false }) as { ok: boolean; provider_configured: boolean; model_fast?: string; model_strong?: string }
}

export async function estimateAi(projectId: string): Promise<AiEstimate> {
  const client = requireSupabase()
  const { data, error } = await client.functions.invoke('ai-analyze', { body: { project_id: projectId, mode: 'estimate' } })
  if (error) throw new Error(error.message ?? String(error))
  if (data && typeof data === 'object' && 'error' in data) throw new Error(String((data as { error: unknown }).error))
  return data as AiEstimate
}

export async function listClaims(projectId: string): Promise<Record<string, unknown>[]> {
  const { data, error } = await requireSupabase()
    .from('claims')
    .select('*')
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })
  if (error) fail(error)
  return (data ?? []) as Record<string, unknown>[]
}

export async function runAiAnalysis(projectId: string): Promise<AiRunResult> {
  const client = requireSupabase()
  const { data, error } = await client.functions.invoke('ai-analyze', { body: { project_id: projectId, mode: 'run' } })
  if (error) throw new Error(error.message ?? String(error))
  if (data && typeof data === 'object' && 'error' in data) throw new Error(String((data as { error: unknown }).error))
  invalidateCache(PROJECT_CACHE_PREFIX)
  return data as AiRunResult
}