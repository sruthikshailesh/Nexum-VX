import type { BadgeVariant } from '@/components/ui/Badge'
import type { FindingType, ReviewStatus } from '@/types/database'

export const findingTypeLabels: Record<FindingType, string> = {
  outdated_doc: 'Outdated doc',
  owner_mismatch: 'Owner mismatch',
  blocked_dependency: 'Blocked dependency',
  missing_rationale: 'Undocumented rationale',
  incomplete_work: 'Incomplete work',
  verified_resolution: 'Verified resolution',
  other: 'Other',
}

export const reviewStatusLabels: Record<ReviewStatus, string> = {
  pending: 'Pending',
  accepted: 'Accepted',
  corrected: 'Corrected',
  rejected: 'Rejected',
}

/** Accepted is verified green, Corrected is purple, Rejected is muted. */
export const reviewStatusVariants: Record<ReviewStatus, BadgeVariant> = {
  pending: 'accent',
  accepted: 'verified',
  corrected: 'primary',
  rejected: 'neutral',
}
