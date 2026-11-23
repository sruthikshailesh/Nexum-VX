export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type EvidenceState = 'verified' | 'partial' | 'conflicting' | 'unknown'
export type RecordType = 'document' | 'meeting' | 'issue' | 'task' | 'pr' | 'commit'
export type SourceKind = 'upload' | 'github'
export type ClaimKind = 'technical' | 'business' | 'decision'
export type EvidenceStance = 'supports' | 'contradicts' | 'mentions'
export type FindingType =
  | 'outdated_doc'
  | 'owner_mismatch'
  | 'blocked_dependency'
  | 'missing_rationale'
  | 'incomplete_work'
  | 'verified_resolution'
  | 'other'
export type ReviewStatus = 'pending' | 'accepted' | 'corrected' | 'rejected'
export type DocKind = 'feature_doc' | 'handover' | 'agent_context'
export type DocStatus = 'draft' | 'accepted'

export type ProfileRow = {
  id: string
  display_name: string | null
  handle: string | null
  avatar_url: string | null
  github_username: string | null
  created_at: string
}

export type ProfileInsert = {
  id?: string
  display_name?: string | null
  handle?: string | null
  avatar_url?: string | null
  github_username?: string | null
  created_at?: string
}

export type ProfileUpdate = {
  id?: string
  display_name?: string | null
  handle?: string | null
  avatar_url?: string | null
  github_username?: string | null
  created_at?: string
}

export type WorkspaceRow = {
  id: string
  owner_id: string
  name: string
  kind: 'personal' | 'team'
  slug: string | null
  created_at: string
  updated_at: string
}

export type WorkspaceInsert = {
  id?: string
  owner_id?: string
  name: string
  kind?: 'personal' | 'team'
  slug?: string | null
  created_at?: string
  updated_at?: string
}

export type WorkspaceUpdate = {
  id?: string
  owner_id?: string
  name?: string
  kind?: 'personal' | 'team'
  slug?: string | null
  created_at?: string
  updated_at?: string
}

export type ProjectRow = {
  id: string
  workspace_id: string
  name: string
  description: string | null
  created_at: string
}

export type ProjectInsert = {
  id?: string
  workspace_id: string
  name: string
  description?: string | null
  created_at?: string
}

export type ProjectUpdate = {
  id?: string
  workspace_id?: string
  name?: string
  description?: string | null
  created_at?: string
}

export type SourceRow = {
  id: string
  project_id: string
  kind: SourceKind
  name: string
  origin_url: string | null
  status: string
  /** Present only when the optional sources.record_count column exists. */
  record_count?: number | null
  /** Upload columns added by 002_sources_upload_fields.sql. */
  file_name?: string | null
  mime?: string | null
  size_bytes?: number | null
  error?: string | null
  /** Legacy Phase 2 columns retained for compatibility. */
  filename?: string | null
  format?: string | null
  created_at: string
}

export type SourceInsert = {
  id?: string
  project_id: string
  kind: SourceKind
  name: string
  origin_url?: string | null
  status?: string
  record_count?: number
  file_name?: string | null
  mime?: string | null
  size_bytes?: number | null
  error?: string | null
  filename?: string | null
  format?: string | null
  created_at?: string
}

export type SourceUpdate = {
  id?: string
  project_id?: string
  kind?: SourceKind
  name?: string
  origin_url?: string | null
  status?: string
  record_count?: number
  file_name?: string | null
  mime?: string | null
  size_bytes?: number | null
  error?: string | null
  filename?: string | null
  format?: string | null
  created_at?: string
}

export type RecordRow = {
  id: string
  project_id: string
  source_id: string | null
  ref_id: string | null
  type: RecordType
  title: string
  body: string | null
  status: string | null
  owner: string | null
  occurred_at: string | null
  metadata: Json
  created_at: string
  updated_at: string
  /** Legacy Phase 2 columns retained for compatibility. */
  external_id?: string | null
  content?: string | null
  record_date?: string | null
  refs?: Json | null
  blocked_by?: Json | null
}

export type RecordInsert = {
  id?: string
  project_id: string
  source_id?: string | null
  ref_id?: string | null
  type: RecordType
  title: string
  body?: string | null
  status?: string | null
  owner?: string | null
  occurred_at?: string | null
  metadata?: Json
  external_id?: string | null
  content?: string | null
  record_date?: string | null
  refs?: Json | null
  blocked_by?: Json | null
  created_at?: string
  updated_at?: string
}

export type RecordUpdate = {
  id?: string
  project_id?: string
  source_id?: string | null
  ref_id?: string | null
  type?: RecordType
  title?: string
  body?: string | null
  status?: string | null
  owner?: string | null
  occurred_at?: string | null
  metadata?: Json
  external_id?: string | null
  content?: string | null
  record_date?: string | null
  refs?: Json | null
  blocked_by?: Json | null
  created_at?: string
  updated_at?: string
}

export type ClaimRow = {
  id: string
  project_id: string
  statement: string
  kind: ClaimKind
  subject: string | null
  state: EvidenceState
  created_at: string
}

export type ClaimInsert = {
  id?: string
  project_id: string
  statement: string
  kind: ClaimKind
  subject?: string | null
  state?: EvidenceState
  created_at?: string
}

export type ClaimUpdate = {
  id?: string
  project_id?: string
  statement?: string
  kind?: ClaimKind
  subject?: string | null
  state?: EvidenceState
  created_at?: string
}

export type EvidenceRow = {
  id: string
  claim_id: string
  record_id: string
  stance: EvidenceStance
  excerpt: string | null
  created_at: string
}

export type EvidenceInsert = {
  id?: string
  claim_id: string
  record_id: string
  stance: EvidenceStance
  excerpt?: string | null
  created_at?: string
}

export type EvidenceUpdate = {
  id?: string
  claim_id?: string
  record_id?: string
  stance?: EvidenceStance
  excerpt?: string | null
  created_at?: string
}

export type FindingRow = {
  id: string
  project_id: string
  origin?: string
  type: FindingType
  title: string
  summary: string | null
  state: EvidenceState
  recommended_action: string | null
  review_status: ReviewStatus
  created_at: string
  rule_id: string | null
  subject: string
  fingerprint: string | null
  evidence_hash: string | null
  reasoning: Json
  open_questions: Json
  caveats: Json
  needs_rereview: boolean
  resolved_at: string | null
  run_id: string | null
  updated_at: string
  /** Human review fields added by 009_review_workflow.sql. */
  reviewed_at: string | null
  reviewed_by: string | null
  human_state: EvidenceState | null
  human_summary: string | null
}

export type FindingInsert = {
  id?: string
  project_id: string
  type: FindingType
  title: string
  summary?: string | null
  state: EvidenceState
  recommended_action?: string | null
  review_status?: ReviewStatus
  created_at?: string
}

export type FindingUpdate = {
  id?: string
  project_id?: string
  type?: FindingType
  title?: string
  summary?: string | null
  state?: EvidenceState
  recommended_action?: string | null
  review_status?: ReviewStatus
  created_at?: string
}

/** Composite primary key: (finding_id, record_id). There is no id column. */
export type FindingRecordRow = {
  finding_id: string
  record_id: string
  note: string | null
  created_at: string
  stance: EvidenceStance
  label: string | null
  position: number
  excerpt: string | null
}

export type FindingRecordInsert = {
  finding_id: string
  record_id: string
  note?: string | null
  created_at?: string
}

export type FindingRecordUpdate = {
  finding_id?: string
  record_id?: string
  note?: string | null
  created_at?: string
}

export type ReviewReason = 'false_positive' | 'not_relevant' | 'already_fixed' | 'other'

export type ReviewRow = {
  id: string
  finding_id: string
  reviewer_id: string
  decision: ReviewStatus
  note: string | null
  created_at: string
  /** Added by 009_review_workflow.sql. */
  reason: ReviewReason | null
  corrected_state: EvidenceState | null
  corrected_summary: string | null
  evidence_hash: string | null
}

export type ReviewInsert = {
  id?: string
  finding_id: string
  reviewer_id?: string
  decision: ReviewStatus
  note?: string | null
  created_at?: string
}

export type ReviewUpdate = {
  id?: string
  finding_id?: string
  reviewer_id?: string
  decision?: ReviewStatus
  note?: string | null
  created_at?: string
}

export type DocumentRow = {
  id: string
  project_id: string
  kind: DocKind
  title: string
  content: string | null
  status: DocStatus
  created_at: string
  /** Versioning and approval fields added by 010_documents_versions.sql. */
  version: number
  previous_version_id: string | null
  source_hash: string | null
  stats: Json
  included_finding_ids: string[]
  generated_at: string
  edited: boolean
  approved_by: string | null
  approved_at: string | null
  approval_note: string | null
  updated_at: string
  superseded: boolean
}

export type DocumentInsert = {
  id?: string
  project_id: string
  kind: DocKind
  title: string
  content?: string | null
  status?: DocStatus
  created_at?: string
  version?: number
  previous_version_id?: string | null
  source_hash?: string | null
  stats?: Json
  included_finding_ids?: string[]
  generated_at?: string
  edited?: boolean
  approved_by?: string | null
  approved_at?: string | null
  approval_note?: string | null
  updated_at?: string
  superseded?: boolean
}

export type DocumentUpdate = {
  id?: string
  project_id?: string
  kind?: DocKind
  title?: string
  content?: string | null
  status?: DocStatus
  created_at?: string
  version?: number
  previous_version_id?: string | null
  source_hash?: string | null
  stats?: Json
  included_finding_ids?: string[]
  generated_at?: string
  edited?: boolean
  approved_by?: string | null
  approved_at?: string | null
  approval_note?: string | null
  updated_at?: string
  superseded?: boolean
}

export type DecisionKind = 'decided' | 'open'
export type DecisionStatus = 'candidate' | 'accepted' | 'rejected' | 'superseded'
export type DecisionStrength = 'strong' | 'weak'
export type DecisionOrigin = 'detected' | 'manual'
export type DecisionRecordRole = 'source' | 'implementation' | 'related'
export type DecisionAction =
  | 'accept'
  | 'reject'
  | 'restore'
  | 'supersede'
  | 'unsupersede'
  | 'edit'

export type DecisionRow = {
  id: string
  project_id: string
  kind: DecisionKind
  status: DecisionStatus
  title: string
  summary: string | null
  rationale: string | null
  decided_at: string | null
  owner: string | null
  strength: DecisionStrength | null
  origin: DecisionOrigin
  fingerprint: string | null
  subject: string
  evidence_hash: string | null
  superseded_by: string | null
  review_note: string | null
  reviewed_at: string | null
  reviewed_by: string | null
  resolved_at: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export type DecisionRecordRow = {
  decision_id: string
  record_id: string
  role: DecisionRecordRole
  excerpt: string | null
  label: string | null
  position: number
}

export type DecisionEventRow = {
  id: string
  decision_id: string
  event: string
  actor: string | null
  note: string | null
  data: Json
  created_at: string
}

export type DecisionRunRow = {
  id: string
  project_id: string
  created_at: string
  records_scanned: number
  found: number
  created: number
  updated: number
  resolved: number
  triggered_by: string | null
}

export type AcceptedDecisionRecordRow = {
  record_id: string
  role: DecisionRecordRole
  excerpt: string | null
  label: string | null
  position: number
  ref_id: string | null
  type: RecordType
  title: string
  body: string | null
  status: string | null
  owner: string | null
  occurred_at: string | null
}

export type AcceptedDecisionRow = DecisionRow & {
  superseded_by_title: string | null
  records: AcceptedDecisionRecordRow[]
}

export type AnalysisRunStatus = 'running' | 'succeeded' | 'failed'

export type AnalysisRunRow = {
  id: string
  project_id: string
  status: AnalysisRunStatus
  rules_version: string | null
  started_at: string
  finished_at: string | null
  record_count: number | null
  findings_created: number | null
  findings_updated: number | null
  findings_unchanged: number | null
  findings_resolved: number | null
  findings_reopened: number | null
  warnings: Json
  error: string | null
  triggered_by: string | null
}

export type AnalysisRunInsert = {
  id?: string
  project_id: string
  status?: AnalysisRunStatus
  rules_version?: string | null
  started_at?: string
  finished_at?: string | null
  record_count?: number | null
  findings_created?: number | null
  findings_updated?: number | null
  findings_unchanged?: number | null
  findings_resolved?: number | null
  findings_reopened?: number | null
  warnings?: Json
  error?: string | null
  triggered_by?: string | null
}

export type AnalysisRunUpdate = {
  id?: string
  project_id?: string
  status?: AnalysisRunStatus
  rules_version?: string | null
  started_at?: string
  finished_at?: string | null
  record_count?: number | null
  findings_created?: number | null
  findings_updated?: number | null
  findings_unchanged?: number | null
  findings_resolved?: number | null
  findings_reopened?: number | null
  warnings?: Json
  error?: string | null
  triggered_by?: string | null
}

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow
        Insert: ProfileInsert
        Update: ProfileUpdate
        Relationships: []
      }
      workspaces: {
        Row: WorkspaceRow
        Insert: WorkspaceInsert
        Update: WorkspaceUpdate
        Relationships: []
      }
      projects: {
        Row: ProjectRow
        Insert: ProjectInsert
        Update: ProjectUpdate
        Relationships: []
      }
      sources: {
        Row: SourceRow
        Insert: SourceInsert
        Update: SourceUpdate
        Relationships: []
      }
      records: {
        Row: RecordRow
        Insert: RecordInsert
        Update: RecordUpdate
        Relationships: []
      }
      claims: {
        Row: ClaimRow
        Insert: ClaimInsert
        Update: ClaimUpdate
        Relationships: []
      }
      evidence: {
        Row: EvidenceRow
        Insert: EvidenceInsert
        Update: EvidenceUpdate
        Relationships: []
      }
      findings: {
        Row: FindingRow
        Insert: FindingInsert
        Update: FindingUpdate
        Relationships: []
      }
      finding_records: {
        Row: FindingRecordRow
        Insert: FindingRecordInsert
        Update: FindingRecordUpdate
        Relationships: []
      }
      reviews: {
        Row: ReviewRow
        Insert: ReviewInsert
        Update: ReviewUpdate
        Relationships: []
      }
      documents: {
        Row: DocumentRow
        Insert: DocumentInsert
        Update: DocumentUpdate
        Relationships: []
      }
      analysis_runs: {
        Row: AnalysisRunRow
        Insert: AnalysisRunInsert
        Update: AnalysisRunUpdate
        Relationships: []
      }
      decisions: {
        Row: DecisionRow
        Insert: Partial<DecisionRow> & { project_id: string; kind: DecisionKind; title: string }
        Update: Partial<DecisionRow>
        Relationships: []
      }
      decision_records: {
        Row: DecisionRecordRow
        Insert: DecisionRecordRow
        Update: Partial<DecisionRecordRow>
        Relationships: []
      }
      decision_events: {
        Row: DecisionEventRow
        Insert: Omit<DecisionEventRow, 'id' | 'created_at'> & { id?: string; created_at?: string }
        Update: Partial<DecisionEventRow>
        Relationships: []
      }
      decision_runs: {
        Row: DecisionRunRow
        Insert: Partial<DecisionRunRow> & { project_id: string }
        Update: Partial<DecisionRunRow>
        Relationships: []
      }
    }
    Views: {
      v_reviewed_findings: {
        Row: {
          id: string
          project_id: string
          type: FindingType
          title: string
          state: EvidenceState
          human_state: EvidenceState | null
          effective_state: EvidenceState
          summary: string | null
          human_summary: string | null
          effective_summary: string | null
          recommended_action: string | null
          evidence_hash: string | null
          review_status: ReviewStatus
          reviewed_at: string | null
          reviewed_by: string | null
          needs_rereview: boolean
          created_at: string
          updated_at: string
          evidence: Json
        }
        Relationships: []
      }
      v_accepted_decisions: {
        Row: AcceptedDecisionRow
        Relationships: []
      }
    }
    Functions: {
      is_project_owner: {
        Args: { p_project_id: string }
        Returns: boolean
      }
      apply_analysis: {
        Args: {
          p_project_id: string
          p_run_id: string
          p_findings: Json
          p_origin?: string
        }
        Returns: Json
      }
      review_finding: {
        Args: {
          p_finding_id: string
          p_decision: ReviewStatus
          p_note?: string | null
          p_reason?: string | null
          p_corrected_state?: EvidenceState | null
          p_corrected_summary?: string | null
          p_expected_hash?: string | null
        }
        Returns: Json
      }
      review_counts: {
        Args: { p_project_id: string }
        Returns: Json
      }
      approve_document: {
        Args: { p_document_id: string; p_note?: string | null }
        Returns: Json
      }
      upsert_decision_candidates: {
        Args: { p_project_id: string; p_items: Json }
        Returns: Json
      }
      review_decision: {
        Args: {
          p_decision_id: string
          p_action: DecisionAction
          p_note?: string | null
          p_title?: string | null
          p_summary?: string | null
          p_rationale?: string | null
          p_decided_at?: string | null
          p_owner?: string | null
          p_superseded_by?: string | null
        }
        Returns: Json
      }
      create_manual_decision: {
        Args: {
          p_project_id: string
          p_kind: DecisionKind
          p_title: string
          p_summary: string | null
          p_rationale: string | null
          p_decided_at: string | null
          p_owner: string | null
          p_refs: string[]
        }
        Returns: Json
      }
      decision_counts: {
        Args: { p_project_id: string }
        Returns: Json
      }
    }
    Enums: {
      evidence_state: EvidenceState
      record_type: RecordType
      source_kind: SourceKind
      claim_kind: ClaimKind
      evidence_stance: EvidenceStance
      finding_type: FindingType
      review_status: ReviewStatus
      doc_kind: DocKind
      doc_status: DocStatus
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}
