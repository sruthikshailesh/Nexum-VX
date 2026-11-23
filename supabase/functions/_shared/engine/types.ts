export type EngineRecord = {
  ref_id: string
  type: string
  title: string
  body: string | null
  status: string | null
  owner: string | null
  occurred_at: string | null
  metadata: Record<string, unknown> | null
}

export type EvidenceStance = 'supports' | 'contradicts' | 'mentions'

export type EngineEvidence = {
  ref_id: string
  label: string
  stance: EvidenceStance
  excerpt: string | null
  position: number
}

export type EngineFinding = {
  rule_id: string
  type: string
  state: string
  title: string
  summary: string
  recommended_action: string
  subject: string
  fingerprint: string
  evidence_hash: string
  reasoning: string[]
  open_questions: string[]
  caveats: string[]
  evidence: EngineEvidence[]
}

export type EngineResult = {
  findings: EngineFinding[]
  warnings: string[]
  stats: { records: number; edges: number; perRule: Record<string, number> }
}

export const STATE_PRIORITY: Record<string, number> = {
  conflicting: 0,
  unknown: 1,
  partial: 2,
  verified: 3,
}

import type { Graph } from './graph.ts'

export type RuleContext = {
  records: EngineRecord[]
  byRef: Map<string, EngineRecord>
  graph: Graph
  warnings: string[]
  normaliseStatus: (v: string | null | undefined) => string
}