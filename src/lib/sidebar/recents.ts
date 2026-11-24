import type { SidebarRecent, SidebarScope } from './types'
import { RECENT_CAP } from './types'

export function isSidebarRecent(value: unknown): value is SidebarRecent {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Record<string, unknown>
  const validKind =
    candidate.kind === 'project' ||
    candidate.kind === 'finding' ||
    candidate.kind === 'decision' ||
    candidate.kind === 'document' ||
    candidate.kind === 'record'

  return (
    validKind &&
    typeof candidate.id === 'string' &&
    (candidate.projectId === null || candidate.projectId === undefined || typeof candidate.projectId === 'string') &&
    typeof candidate.label === 'string' &&
    typeof candidate.ts === 'number' &&
    Number.isFinite(candidate.ts) &&
    (candidate.to === undefined || typeof candidate.to === 'string')
  )
}

export function normalizeRecents(value: unknown): SidebarRecent[] {
  if (!Array.isArray(value)) return []
  const result: SidebarRecent[] = []
  const seen = new Set<string>()

  for (const entry of value) {
    if (!isSidebarRecent(entry)) continue
    const key = `${entry.kind}:${entry.id}`
    if (seen.has(key)) continue
    seen.add(key)
    result.push({
      kind: entry.kind,
      id: entry.id,
      projectId: entry.projectId ?? null,
      label: entry.label,
      ts: entry.ts,
      to: entry.to,
    })
  }

  return result.slice(0, RECENT_CAP)
}

export function pushRecentToList(
  items: readonly SidebarRecent[],
  item: Omit<SidebarRecent, 'ts'> & { ts?: number },
  cap: number = RECENT_CAP,
): SidebarRecent[] {
  const ts = typeof item.ts === 'number' && Number.isFinite(item.ts) ? item.ts : Date.now()
  const nextItem: SidebarRecent = {
    kind: item.kind,
    id: item.id,
    projectId: item.projectId ?? null,
    label: item.label,
    ts,
    to: item.to,
  }

  const filtered = items.filter((entry) => !(entry.kind === item.kind && entry.id === item.id))
  return [nextItem, ...filtered].slice(0, cap)
}

export function clearRecentsList(): SidebarRecent[] {
  return []
}

export function recentsStorageKey(scope: SidebarScope): string {
  return `nexum.sidebar.recents.${scope.userId ?? ''}:${scope.workspaceId ?? ''}`
}

export function readRecents(storage: Storage, scope: SidebarScope): SidebarRecent[] {
  try {
    const raw = storage.getItem(recentsStorageKey(scope))
    if (!raw) return []
    return normalizeRecents(JSON.parse(raw))
  } catch {
    return []
  }
}

export function writeRecents(storage: Storage, scope: SidebarScope, items: readonly SidebarRecent[]): void {
  try {
    storage.setItem(recentsStorageKey(scope), JSON.stringify(items))
  } catch {
    // ignore quota / privacy mode
  }
}

export function pushRecent(
  storage: Storage,
  scope: SidebarScope,
  item: Omit<SidebarRecent, 'ts'> & { ts?: number },
  cap: number = RECENT_CAP,
): SidebarRecent[] {
  const next = pushRecentToList(readRecents(storage, scope), item, cap)
  writeRecents(storage, scope, next)
  return next
}

export function clearRecents(storage: Storage, scope: SidebarScope): SidebarRecent[] {
  const next: SidebarRecent[] = []
  writeRecents(storage, scope, next)
  return next
}
