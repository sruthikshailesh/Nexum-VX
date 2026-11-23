import type { EvidenceState } from '@/types/database'

export interface EvidenceStateMeta {
  label: string
  description: string
  /** Theme token that carries this state's colour. */
  colorToken: string
  dotClassName: string
  badgeClassName: string
}

export const evidenceStates: Record<EvidenceState, EvidenceStateMeta> = {
  verified: {
    label: 'Verified',
    description: 'Supported by consistent evidence',
    colorToken: '--verified',
    dotClassName: 'bg-evidence-verified',
    badgeClassName: 'border-evidence-verified bg-surface-2 text-evidence-verified',
  },
  partial: {
    label: 'Partially verified',
    description: 'Some evidence exists. Completion is unconfirmed',
    colorToken: '--partial',
    dotClassName: 'bg-evidence-partial',
    badgeClassName: 'border-evidence-partial bg-surface-2 text-evidence-partial',
  },
  conflicting: {
    label: 'Conflicting',
    description: 'Sources disagree, or an older record is outdated',
    colorToken: '--conflicting',
    dotClassName: 'bg-evidence-conflicting',
    badgeClassName: 'border-evidence-conflicting bg-surface-2 text-evidence-conflicting',
  },
  unknown: {
    label: 'Unknown',
    description: 'No evidence found. Absence is not proof',
    colorToken: '--unknown',
    dotClassName: 'bg-evidence-unknown',
    badgeClassName: 'border-evidence-unknown bg-surface-2 text-evidence-unknown',
  },
}

/** Display order everywhere evidence states are listed. */
export const evidenceStateOrder: EvidenceState[] = ['verified', 'partial', 'conflicting', 'unknown']

/** Segments for a four-state bar, using the state fill colours. */
export function evidenceSegments(
  counts: Partial<Record<EvidenceState, number>>,
): { key: string; label: string; count: number; className: string }[] {
  return evidenceStateOrder.map((state) => ({
    key: state,
    label: evidenceStates[state].label,
    count: counts[state] ?? 0,
    className: evidenceStates[state].dotClassName,
  }))
}
