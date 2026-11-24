import { describe, expect, it } from 'vitest'
import {
  inboxSeenKey,
  markAllSeen,
  markSeen,
  pruneSeen,
  readSeen,
  unseenItems,
} from '@/lib/inbox/seen'
import type { InboxItem } from '@/lib/inbox/derive'

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value)
    },
    dump: () => values,
  }
}

function item(partial: Partial<InboxItem> = {}): InboxItem {
  return {
    key: partial.key ?? 'pending_review:p1',
    kind: 'pending_review',
    projectId: 'p1',
    projectName: 'ShopSphere',
    sentence: '1 finding is waiting for review.',
    to: '/projects/p1/findings',
    count: 1,
    fingerprint: partial.fingerprint ?? 'pending_review:1:0',
    at: null,
    ...partial,
  }
}

describe('inbox seen state', () => {
  it('namespaces storage per user', () => {
    expect(inboxSeenKey('u1')).not.toBe(inboxSeenKey('u2'))
  })

  it('marks items seen and hides only their fingerprints', () => {
    const storage = memoryStorage()
    const first = item()
    const second = item({ key: 'stale_analysis:p1', fingerprint: 'stale_analysis:1:2' })

    markSeen(storage, 'u1', [first.fingerprint])

    expect(unseenItems([first, second], readSeen(storage, 'u1'))).toEqual([second])
  })

  it('shows a seen item again when its count changes', () => {
    const storage = memoryStorage()
    markSeen(storage, 'u1', [item().fingerprint])

    const changed = item({ count: 2, fingerprint: 'pending_review:2:0' })
    expect(unseenItems([changed], readSeen(storage, 'u1'))).toEqual([changed])
  })

  it('marks all items at once', () => {
    const storage = memoryStorage()
    const items = [item(), item({ key: 'b', fingerprint: 'b:1' })]

    markAllSeen(storage, 'u1', items)
    expect(unseenItems(items, readSeen(storage, 'u1'))).toEqual([])
  })

  it('tolerates corrupt or non-array storage', () => {
    const corrupt = memoryStorage({ [inboxSeenKey('u1')]: '{not json' })
    const wrongShape = memoryStorage({ [inboxSeenKey('u1')]: '{"seen":true}' })

    expect(readSeen(corrupt, 'u1').size).toBe(0)
    expect(readSeen(wrongShape, 'u1').size).toBe(0)
    expect(() => markSeen(corrupt, 'u1', ['x'])).not.toThrow()
  })

  it('prunes fingerprints that no longer match a live item', () => {
    const storage = memoryStorage()
    markSeen(storage, 'u1', ['old:1', 'live:1'])

    const next = pruneSeen(storage, 'u1', [item({ fingerprint: 'live:1' })])
    expect([...next]).toEqual(['live:1'])
  })
})
