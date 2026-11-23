/**
 * The last few records and projects opened from the command palette.
 * Purely client-side convenience state; never treated as project data.
 */

export interface RecentEntry {
  id: string
  kind: 'project' | 'record'
  label: string
  hint?: string
  to: string
  projectId?: string
  openedAt: number
}

const RECENT_KEY = 'nexum.recent'
const LIMIT = 5

export function readRecent(): RecentEntry[] {
  try {
    const raw = window.localStorage.getItem(RECENT_KEY)
    if (!raw) return []

    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []

    return parsed
      .filter((entry): entry is RecentEntry => {
        if (typeof entry !== 'object' || entry === null) return false
        const candidate = entry as Record<string, unknown>
        return (
          typeof candidate.id === 'string' &&
          (candidate.kind === 'project' || candidate.kind === 'record') &&
          typeof candidate.label === 'string' &&
          typeof candidate.to === 'string'
        )
      })
      .slice(0, LIMIT)
  } catch {
    return []
  }
}

export function pushRecent(entry: Omit<RecentEntry, 'openedAt'>): void {
  try {
    const next = [
      { ...entry, openedAt: Date.now() },
      ...readRecent().filter((item) => item.id !== entry.id),
    ].slice(0, LIMIT)

    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next))
  } catch {
    // ignore quota / privacy mode
  }
}
