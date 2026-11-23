export type CompleteResult = { text: string; usage?: { prompt_tokens?: number; completion_tokens?: number } }

export function providerConfigured(): boolean {
  return Boolean(Deno.env.get('AI_API_KEY') && Deno.env.get('AI_BASE_URL'))
}

export function modelFast(): string {
  return Deno.env.get('AI_MODEL_FAST') ?? ''
}

export function modelStrong(): string {
  return Deno.env.get('AI_MODEL_STRONG') ?? ''
}

export async function complete(
  messages: { role: string; content: string }[],
  opts: { model: string; maxTokens: number },
): Promise<CompleteResult> {
  const apiKey = Deno.env.get('AI_API_KEY')
  const baseUrl = Deno.env.get('AI_BASE_URL')
  if (!apiKey || !baseUrl) throw new Error('AI provider not configured')

  const url = `${baseUrl.replace(/\/$/, '')}/chat/completions`
  const body: Record<string, unknown> = {
    model: opts.model,
    messages,
    temperature: 0,
    max_tokens: opts.maxTokens,
  }
  // try json_object if supported; provider may ignore
  body.response_format = { type: 'json_object' }

  let attempt = 0
  const maxAttempts = 3
  let lastErr: unknown = null
  while (attempt < maxAttempts) {
    attempt++
    try {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 60000)
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      })
      clearTimeout(timeout)

      if (res.status === 429 || (res.status >= 500 && res.status < 600)) {
        const retryAfter = res.headers.get('Retry-After')
        const delay = retryAfter ? Number(retryAfter) * 1000 : Math.min(1000 * 2 ** (attempt - 1), 8000)
        await new Promise((r) => setTimeout(r, delay))
        lastErr = new Error(`HTTP ${res.status}`)
        continue
      }
      if (!res.ok) {
        // maybe response_format unsupported; retry without it
        if (attempt === 1) {
          delete body.response_format
          attempt-- // retry same attempt count? simpler: continue
          // adjust: just continue without decrement to avoid infinite; instead break
        }
        throw new Error(`HTTP ${res.status}`)
      }
      const json = await res.json()
      const text = json?.choices?.[0]?.message?.content ?? ''
      const usage = json?.usage
      return { text, usage: usage ? { prompt_tokens: usage.prompt_tokens, completion_tokens: usage.completion_tokens } : undefined }
    } catch (err) {
      lastErr = err
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, Math.min(1000 * 2 ** (attempt - 1), 8000)))
        continue
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('AI request failed')
}

export async function modelsAvailable(): Promise<{ ok: boolean; models: string[] }> {
  const apiKey = Deno.env.get('AI_API_KEY')
  const baseUrl = Deno.env.get('AI_BASE_URL')
  if (!apiKey || !baseUrl) return { ok: false, models: [] }
  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, '')}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    })
    if (!res.ok) return { ok: false, models: [] }
    const json = await res.json()
    const models = (json?.data ?? []).map((m: { id?: string }) => m.id).filter(Boolean)
    return { ok: true, models }
  } catch {
    return { ok: false, models: [] }
  }
}