import type { DecisionCounts } from '@/lib/api/decisions'
import type { ReviewCounts } from '@/lib/api/reviews'
import type {
  AnalysisRunStatus,
  DocKind,
  DocStatus,
  EvidenceState,
  RecordType,
  ReviewStatus,
} from '@/types/database'

/** Records as the Overview cards and Inbox need them, already flattened. */
export interface OverviewRecord {
  refId: string
  type: RecordType
  title: string
  body: string | null
  metadata: unknown
  status: string | null
  owner: string | null
  occurredAt: string | null
  updatedAt: string | null
}

export interface OverviewFinding {
  id: string
  title: string
  state: EvidenceState
  reviewStatus: ReviewStatus
  resolvedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface OverviewDocument {
  kind: DocKind
  status: DocStatus
  version: number
  generatedAt: string | null
  /** Hash stored with the version; null when the row has none. */
  sourceHash: string | null
  /**
   * Same hash comparison the Outputs tab makes. Null when either hash is
   * unavailable, so the UI shows nothing instead of guessing.
   */
  stale: boolean | null
}

export interface OverviewRun {
  id: string
  status: AnalysisRunStatus
  finishedAt: string | null
  error: string | null
}

/** One project's facts, loaded once and shared by the cards and the Inbox. */
export interface ProjectFacts {
  id: string
  name: string
  /** Most recent of the project's creation and its latest record change. */
  activityAt: string
  records: OverviewRecord[]
  findings: OverviewFinding[]
  documents: OverviewDocument[]
  latestRecordChange: string | null
  latestRun: OverviewRun | null
  reviews: ReviewCounts | null
  decisions: DecisionCounts | null
}
