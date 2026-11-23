import type { EvidenceState } from '@/types/database'

export interface EvidenceStateMeta {
  label: string
  description: string
  /** Theme token that carries this state's colour. */
  colorToken: string
  /** Text colour, used for the glowing dot. */
  textClassName: string
  dotClassName: string
  badgeClassName: string
}

export const evidenceStates: Record<EvidenceState, EvidenceStateMeta> = {
  verified: {
    label: 'Verified',
    description: 'Supported by consistent evidence',
    colorToken: '--verified',
    textClassName: 'text-evidence-verified',
    dotClassName: 'bg-evidence-verified',
    badgeClassName:
      'border-evidence-verified-border bg-evidence-verified-soft text-evidence-verified',
  },
  partial: {
    label: 'Partially verified',
    description: 'Some evidence exists. Completion is unconfirmed',
    colorToken: '--partial',
    textClassName: 'text-evidence-partial',
    dotClassName: 'bg-evidence-partial',
    badgeClassName:
      'border-evidence-partial-border bg-evidence-partial-soft text-evidence-partial',
  },
  conflicting: {
    label: 'Conflicting',
    description: 'Sources disagree, or an older record is outdated',
    colorToken: '--conflicting',
    textClassName: 'text-evidence-conflicting',
    dotClassName: 'bg-evidence-conflicting',
    badgeClassName:
      'border-evidence-conflicting-border bg-evidence-conflicting-soft text-evidence-conflicting',
  },
  unknown: {
    label: 'Unknown',
    description: 'No evidence found. Absence is not proof',
    colorToken: '--unknown',
    textClassName: 'text-evidence-unknown',
    dotClassName: 'bg-evidence-unknown',
    badgeClassName:
      'border-evidence-unknown-border bg-evidence-unknown-soft text-evidence-unknown',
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
