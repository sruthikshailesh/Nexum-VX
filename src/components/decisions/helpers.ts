import type { DecisionItem } from '@/lib/api/decisions'

export type Tone = 'neutral' | 'purple' | 'green' | 'gold' | 'muted' | 'partial'

export interface ChipDescriptor {
  label: string
  tone: Tone
}

export function kindChip(kind: DecisionItem['kind']): ChipDescriptor {
  return kind === 'decided'
    ? { label: 'Decided', tone: 'neutral' }
    : { label: 'Open', tone: 'gold' }
}

export function statusChip(status: DecisionItem['status']): ChipDescriptor {
  switch (status) {
    case 'candidate':
      return { label: 'Candidate', tone: 'purple' }
    case 'accepted':
      return { label: 'Accepted', tone: 'green' }
    case 'rejected':
      return { label: 'Rejected', tone: 'muted' }
    case 'superseded':
      return { label: 'Superseded', tone: 'muted' }
  }
}

export function strengthChip(strength: DecisionItem['strength']): ChipDescriptor | null {
  if (strength !== 'weak') return null
  return { label: 'Weak signal', tone: 'muted' }
}

export function implementationChip(
  status: DecisionItem['implementationStatus'],
): ChipDescriptor {
  switch (status) {
    case 'code_recorded':
      return { label: 'Merged code recorded', tone: 'green' }
    case 'in_progress':
      return { label: 'Work in progress', tone: 'partial' }
    case 'none':
      return { label: 'No code evidence', tone: 'muted' }
  }
}

export const TONE_CLASSES: Record<Tone, string> = {
  neutral: 'border-border bg-surface-2 text-text',
  purple: 'border-primary-border bg-primary-soft text-primary',
  green: 'border-evidence-verified bg-evidence-verified/10 text-evidence-verified',
  gold: 'border-accent bg-accent-soft text-accent',
  muted: 'border-border bg-surface-2 text-muted',
  partial: 'border-evidence-partial bg-evidence-partial/10 text-evidence-partial',
}

export function toneClasses(tone: Tone): string {
  return TONE_CLASSES[tone]
}

export interface DecisionFilters {
  status: DecisionItem['status'] | 'all'
  kind: DecisionItem['kind'] | 'all'
  implementation: DecisionItem['implementationStatus'] | 'all'
  search: string
}

export function applyFilters(items: DecisionItem[], filters: DecisionFilters): DecisionItem[] {
  const search = filters.search.trim().toLowerCase()
  return items
    .filter((item) => {
      if (filters.status !== 'all' && item.status !== filters.status) return false
      if (filters.kind !== 'all' && item.kind !== filters.kind) return false
      if (filters.implementation !== 'all' && item.implementationStatus !== filters.implementation)
        return false
      if (search.length > 0) {
        const haystack = [
          item.title,
          item.rationale ?? '',
          item.summary ?? '',
          item.owner ?? '',
          item.subject,
          ...item.sources.map((s) => `${s.refId} ${s.title}`),
        ]
          .join(' ')
          .toLowerCase()
        if (!haystack.includes(search)) return false
      }
      return true
    })
    .sort((a, b) => {
      const statusOrder: Record<DecisionItem['status'], number> = {
        candidate: 0,
        accepted: 1,
        superseded: 2,
        rejected: 3,
      }
      if (statusOrder[a.status] !== statusOrder[b.status]) {
        return statusOrder[a.status] - statusOrder[b.status]
      }
      const da = a.decidedAt ?? ''
      const db = b.decidedAt ?? ''
      if (da !== db) return db.localeCompare(da)
      return a.title.localeCompare(b.title)
    })
}

export interface TimelineGroup {
  month: string
  items: DecisionItem[]
}

export function groupByMonth(items: DecisionItem[]): TimelineGroup[] {
  const groups = new Map<string, DecisionItem[]>()
  for (const item of items) {
    const date = item.decidedAt ?? item.createdAt
    const month = date ? date.slice(0, 7) : 'Undated'
    const list = groups.get(month) ?? []
    list.push(item)
    groups.set(month, list)
  }
  const keys = [...groups.keys()].sort((a, b) => b.localeCompare(a))
  return keys.map((month) => ({ month, items: groups.get(month) ?? [] }))
}

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}
