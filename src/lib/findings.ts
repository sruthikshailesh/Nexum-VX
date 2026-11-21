import type { BadgeVariant } from '@/components/ui/Badge'
import type { FindingType, ReviewStatus } from '@/types/database'

export const findingTypeLabels: Record<FindingType, string> = {
  outdated_doc: 'Outdated doc',
  owner_mismatch: 'Owner mismatch',
  blocked_dependency: 'Blocked dependency',
  missing_rationale: 'Undocumented rationale',
  incomplete_work: 'Incomplete work',
  other: 'Other',
}

export const reviewStatusLabels: Record<ReviewStatus, string> = {
  pending: 'Pending review',
  accepted: 'Accepted',
  corrected: 'Corrected',
  rejected: 'Rejected',
}

export const reviewStatusVariants: Record<ReviewStatus, BadgeVariant> = {
  pending: 'accent',
  accepted: 'verified',
  corrected: 'partial',
  rejected: 'conflicting',
}
