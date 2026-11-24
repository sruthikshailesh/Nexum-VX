import type { SidebarSection } from './types'

// v2 starts with Projects expanded for everyone; an explicit choice sticks.
const SECTION_KEY = 'nexum.sidebar.sections.v2'

export function defaultSectionState(): Record<SidebarSection, boolean> {
  return { pinned: true, projects: true, recents: true }
}

export function normalizeSectionState(value: unknown): Record<SidebarSection, boolean> {
  const base = defaultSectionState()
  if (typeof value !== 'object' || value === null) return base

  const candidate = value as Record<string, unknown>
  for (const section of ['pinned', 'projects', 'recents'] as const) {
    if (typeof candidate[section] === 'boolean') {
      base[section] = candidate[section] as boolean
    }
  }

  return base
}

export function readSectionState(storage: Storage): Record<SidebarSection, boolean> {
  try {
    const raw = storage.getItem(SECTION_KEY)
    if (!raw) return defaultSectionState()
    return normalizeSectionState(JSON.parse(raw))
  } catch {
    return defaultSectionState()
  }
}

export function writeSectionState(storage: Storage, state: Record<SidebarSection, boolean>): void {
  try {
    storage.setItem(SECTION_KEY, JSON.stringify(state))
  } catch {
    // ignore
  }
}
