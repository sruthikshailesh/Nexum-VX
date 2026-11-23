export type ClaimKind = 'technical' | 'business' | 'decision'

export type ClaimAssertion = 'states' | 'negates' | 'plans' | 'completed' | 'undecided'

export type ClaimState = 'conflicting' | 'verified' | 'partial' | 'unknown'

export type EvidenceStance = 'supports' | 'contradicts' | 'mentions' | 'none'

export type AiFindingOrigin = 'rules' | 'ai'

export type ExtractedClaim = {
  statement: string
  kind: ClaimKind
  subject: string
  assertion: ClaimAssertion
  excerpt: string
  confidence: number
}

export type Claim = ExtractedClaim & {
  id?: string
  source_record_id?: string
  source_ref?: string
  content_hash?: string
  active?: boolean
  state?: ClaimState
  reasoning?: string[]
  caveats?: string[]
}

export type EvidenceAssessment = {
  ref_id: string
  stance: EvidenceStance
  excerpt: string
  reason: string
}

export type EvidenceRow = {
  claim_id?: string
  record_id?: string
  ref_id?: string
  stance: EvidenceStance
  excerpt: string | null
  reason?: string | null
}

export type CompleteFn = (
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[],
  opts: { model: string; maxTokens: number },
) => Promise<{ text: string; usage?: { prompt_tokens?: number; completion_tokens?: number } }>

export type RedactionResult = { text: string; count: number }

export type AiRunSummary = {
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
  truncated: boolean
  budget_exceeded: boolean
}