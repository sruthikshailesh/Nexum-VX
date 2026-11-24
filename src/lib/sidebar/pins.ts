import type { SidebarPin, SidebarScope } from './types'
import { PIN_CAP } from './types'

export function isSidebarPin(value: unknown): value is SidebarPin {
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
    Number.isFinite(candidate.ts)
  )
}

export function normalizePins(value: unknown): SidebarPin[] {
  if (!Array.isArray(value)) return []
  const result: SidebarPin[] = []
  const seen = new Set<string>()

  for (const entry of value) {
    if (!isSidebarPin(entry)) continue
    const key = `${entry.kind}:${entry.id}`
    if (seen.has(key)) continue
    seen.add(key)
    result.push({
      kind: entry.kind,
      id: entry.id,
      projectId: entry.projectId ?? null,
      label: entry.label,
      ts: entry.ts,
    })
  }

  return result.slice(-PIN_CAP)
}

export function addPinToList(
  items: readonly SidebarPin[],
  item: Omit<SidebarPin, 'ts'> & { ts?: number },
  cap: number = PIN_CAP,
): SidebarPin[] {
  const ts = typeof item.ts === 'number' && Number.isFinite(item.ts) ? item.ts : Date.now()
  const nextItem: SidebarPin = {
    kind: item.kind,
    id: item.id,
    projectId: item.projectId ?? null,
    label: item.label,
    ts,
  }

  const filtered = items.filter((entry) => !(entry.kind === item.kind && entry.id === item.id))
  const next = [...filtered, nextItem]

  if (next.length <= cap) return next
  return next.slice(next.length - cap)
}

export function removePinFromList(
  items: readonly SidebarPin[],
  kind: SidebarPin['kind'],
  id: string,
): SidebarPin[] {
  return items.filter((entry) => !(entry.kind === kind && entry.id === id))
}

export function movePinInList(
  items: readonly SidebarPin[],
  kind: SidebarPin['kind'],
  id: string,
  direction: 'up' | 'down',
): SidebarPin[] {
  const index = items.findIndex((entry) => entry.kind === kind && entry.id === id)
  if (index < 0) return [...items]

  const targetIndex = direction === 'up' ? index - 1 : index + 1
  if (targetIndex < 0 || targetIndex >= items.length) return [...items]

  const next = [...items]
  const [moved] = next.splice(index, 1)
  next.splice(targetIndex, 0, moved)
  return next
}

export function pinsStorageKey(scope: SidebarScope): string {
  return `nexum.sidebar.pins.${scope.userId ?? ''}:${scope.workspaceId ?? ''}`
}

export function readPins(storage: Storage, scope: SidebarScope): SidebarPin[] {
  try {
    const raw = storage.getItem(pinsStorageKey(scope))
    if (!raw) return []
    return normalizePins(JSON.parse(raw))
  } catch {
    return []
  }
}

export function writePins(storage: Storage, scope: SidebarScope, items: readonly SidebarPin[]): void {
  try {
    storage.setItem(pinsStorageKey(scope), JSON.stringify(items))
  } catch {
    // ignore quota / privacy mode
  }
}

export function addPin(
  storage: Storage,
  scope: SidebarScope,
  item: Omit<SidebarPin, 'ts'> & { ts?: number },
  cap: number = PIN_CAP,
): SidebarPin[] {
  const next = addPinToList(readPins(storage, scope), item, cap)
  writePins(storage, scope, next)
  return next
}

export function removePin(
  storage: Storage,
  scope: SidebarScope,
  kind: SidebarPin['kind'],
  id: string,
): SidebarPin[] {
  const next = removePinFromList(readPins(storage, scope), kind, id)
  writePins(storage, scope, next)
  return next
}

export function movePin(
  storage: Storage,
  scope: SidebarScope,
  kind: SidebarPin['kind'],
  id: string,
  direction: 'up' | 'down',
): SidebarPin[] {
  const next = movePinInList(readPins(storage, scope), kind, id, direction)
  writePins(storage, scope, next)
  return next
}

export function isPinned(items: readonly SidebarPin[], kind: SidebarPin['kind'], id: string): boolean {
  return items.some((entry) => entry.kind === kind && entry.id === id)
}
