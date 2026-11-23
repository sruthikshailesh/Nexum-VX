import type {
  DocKind,
  EvidenceState,
  EvidenceStance,
  FindingType,
  Json,
  RecordType,
  ReviewStatus,
} from '@/types/database'

/**
 * Output generation is deterministic: every value a template prints comes from
 * this input, including the timestamp. No AI, no network, no React.
 */

export interface OutputProject {
  id: string
  name: string
  description?: string | null
}

/** A project record as the generators need it. */
export interface OutputRecord {
  id?: string
  ref_id: string
  type: RecordType
  title: string
  body: string | null
  status: string | null
  owner: string | null
  occurred_at: string | null
  metadata: Json
}

/** One connector between two ref IDs, from the shared undirected graph. */
export interface OutputRelation {
  from: string
  to: string
}

export interface OutputEvidence {
  ref_id: string
  stance: EvidenceStance
  label?: string | null
  excerpt: string | null
  position?: number
}

/**
 * A reviewed finding with the human correction applied. Only accepted and
 * corrected findings reach this type.
 */
export interface ReviewedFinding {
  id: string
  type: FindingType
  title: string
  effective_state: EvidenceState
  effective_summary: string | null
  recommended_action: string | null
  caveats: string[]
  open_questions: string[]
  evidence: OutputEvidence[]
  evidence_hash: string | null
  review_status: Extract<ReviewStatus, 'accepted' | 'corrected'>
  review_note: string | null
}

export interface OutputDecision {
  id: string
  kind: 'decided' | 'open'
  status: 'accepted' | 'superseded'
  title: string
  summary: string | null
  rationale: string | null
  decidedAt: string | null
  owner: string | null
  evidenceHash: string | null
  supersededByTitle: string | null
  sources: Array<{ refId: string; title: string; excerpt: string | null }>
  implementation: Array<{ refId: string; title: string }>
  relatedFindingTitles: string[]
}

export interface GenerationInput {
  project: OutputProject
  /** Injected so tests are deterministic. ISO timestamp. */
  generatedAt: string
  records: OutputRecord[]
  relations: OutputRelation[]
  reviewedFindings: ReviewedFinding[]
  pendingCount: number
  pendingTitles: string[]
  rejectedCount: number
  decisions: OutputDecision[]
}

export interface OutputStats {
  recordsUsed: number
  findingsUsed: number
  accepted: number
  corrected: number
  pendingExcluded: number
}

export interface GeneratedDocument {
  kind: DocKind
  title: string
  markdown: string
  /** Stable hash of the generation input; the staleness key. */
  sourceHash: string
  stats: OutputStats
  includedFindingIds: string[]
}

export type OutputKind = Extract<DocKind, 'handover' | 'feature_doc' | 'agent_context'>
