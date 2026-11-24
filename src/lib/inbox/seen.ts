import type { InboxItem } from '@/lib/inbox/derive'

/**
 * Seen state for the Inbox bell. A fingerprint is stored per item; when the
 * underlying count or hash changes the fingerprint changes and the item comes
 * back. Storage failures and corrupt JSON are ignored.
 */

const PREFIX = 'nexum.inboxSeen'
const MAX_ENTRIES = 200

type ReadableStorage = Pick<Storage, 'getItem'>
type WritableStorage = Pick<Storage, 'getItem' | 'setItem'>

export function inboxSeenKey(userId: string | null): string {
  return `${PREFIX}:${userId ?? 'anonymous'}`
}

function parseSeen(raw: string | null): Set<string> {
  if (!raw) return new Set()

  try {
    const parsed: unknown = JSON.parse(raw)

    if (!Array.isArray(parsed)) {
      return new Set()
    }

    return new Set(parsed.filter((value): value is string => typeof value === 'string'))
  } catch {
    return new Set()
  }
}

export function readSeen(storage: ReadableStorage, userId: string | null): Set<string> {
  try {
    return parseSeen(storage.getItem(inboxSeenKey(userId)))
  } catch {
    return new Set()
  }
}

function persist(storage: WritableStorage, userId: string | null, seen: Set<string>): void {
  try {
    const values = [...seen].slice(-MAX_ENTRIES)
    storage.setItem(inboxSeenKey(userId), JSON.stringify(values))
  } catch {
    // Privacy mode or quota: seen state simply does not persist.
  }
}

/** Adds fingerprints and returns the updated set. */
export function markSeen(
  storage: WritableStorage,
  userId: string | null,
  fingerprints: string[],
): Set<string> {
  const seen = readSeen(storage, userId)

  for (const fingerprint of fingerprints) {
    seen.add(fingerprint)
  }

  persist(storage, userId, seen)
  return seen
}

export function markAllSeen(
  storage: WritableStorage,
  userId: string | null,
  items: InboxItem[],
): Set<string> {
  return markSeen(
    storage,
    userId,
    items.map((item) => item.fingerprint),
  )
}

export function unseenItems(items: InboxItem[], seen: Set<string>): InboxItem[] {
  return items.filter((item) => !seen.has(item.fingerprint))
}

/** Fingerprints that no longer match a live item are pruned on each read. */
export function pruneSeen(
  storage: WritableStorage,
  userId: string | null,
  items: InboxItem[],
): Set<string> {
  const live = new Set(items.map((item) => item.fingerprint))
  const seen = readSeen(storage, userId)
  const next = new Set([...seen].filter((fingerprint) => live.has(fingerprint)))
  persist(storage, userId, next)
  return next
}
