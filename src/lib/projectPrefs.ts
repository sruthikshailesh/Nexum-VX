const CHECKLIST_PREFIX = 'nexum.checklistDismissed.'
const DENSITY_KEY = 'nexum.recordsDensity'

export type RecordDensity = 'comfortable' | 'compact'

export function readChecklistDismissed(projectId: string): boolean {
  try {
    return window.localStorage.getItem(`${CHECKLIST_PREFIX}${projectId}`) === '1'
  } catch {
    return false
  }
}

export function writeChecklistDismissed(projectId: string, dismissed: boolean): void {
  try {
    const key = `${CHECKLIST_PREFIX}${projectId}`

    if (dismissed) {
      window.localStorage.setItem(key, '1')
    } else {
      window.localStorage.removeItem(key)
    }
  } catch {
    // Storage may be unavailable (private mode); dismissal still works in memory.
  }
}

export function readDensity(): RecordDensity {
  try {
    return window.localStorage.getItem(DENSITY_KEY) === 'compact' ? 'compact' : 'comfortable'
  } catch {
    return 'comfortable'
  }
}

export function writeDensity(density: RecordDensity): void {
  try {
    window.localStorage.setItem(DENSITY_KEY, density)
  } catch {
    // ignore
  }
}
