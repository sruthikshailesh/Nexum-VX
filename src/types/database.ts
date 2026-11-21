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
  | 'other'
export type ReviewStatus = 'pending' | 'accepted' | 'corrected' | 'rejected'
export type DocKind = 'feature_doc' | 'handover' | 'agent_context'
export type DocStatus = 'draft' | 'accepted'

export type WorkspaceRow = {
  id: string
  owner_id: string
  name: string
  created_at: string
}

export type WorkspaceInsert = {
  id?: string
  owner_id?: string
  name: string
  created_at?: string
}

export type WorkspaceUpdate = {
  id?: string
  owner_id?: string
  name?: string
  created_at?: string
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
  created_at?: string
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
  created_at?: string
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
  type: FindingType
  title: string
  summary: string | null
  state: EvidenceState
  recommended_action: string | null
  review_status: ReviewStatus
  created_at: string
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

export type ReviewRow = {
  id: string
  finding_id: string
  reviewer_id: string
  decision: ReviewStatus
  note: string | null
  created_at: string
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
}

export type DocumentInsert = {
  id?: string
  project_id: string
  kind: DocKind
  title: string
  content?: string | null
  status?: DocStatus
  created_at?: string
}

export type DocumentUpdate = {
  id?: string
  project_id?: string
  kind?: DocKind
  title?: string
  content?: string | null
  status?: DocStatus
  created_at?: string
}

export type Database = {
  public: {
    Tables: {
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
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      is_project_owner: {
        Args: { p_project_id: string }
        Returns: boolean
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
