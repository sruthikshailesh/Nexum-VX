import { describe, it, expect } from 'vitest'
import { PIN_CAP, RECENT_CAP } from './types'
import {
  addPinToList,
  removePinFromList,
  movePinInList,
  normalizePins,
  readPins,
  writePins,
  addPin,
  removePin,
} from './pins'
import {
  pushRecentToList,
  clearRecentsList,
  readRecents,
  pushRecent,
  clearRecents,
} from './recents'
import { normalizeSectionState, readSectionState } from './sections'

function makeStorage(): Storage {
  const data = new Map<string, string>()
  return {
    getItem: (key) => (data.has(key) ? data.get(key)! : null),
    setItem: (key, value) => {
      data.set(key, value)
    },
    removeItem: (key) => {
      data.delete(key)
    },
    clear: () => data.clear(),
    key: (index) => Array.from(data.keys())[index] ?? null,
    get length() {
      return data.size
    },
  }
}

describe('pins', () => {
  it('adds and removes', () => {
    const item = { kind: 'project' as const, id: 'p1', projectId: null, label: 'Project' }
    const added = addPinToList([], item)
    expect(added).toHaveLength(1)
    expect(added[0].id).toBe('p1')
    expect(removePinFromList(added, 'project', 'p1')).toHaveLength(0)
  })

  it('dedupes by kind and id', () => {
    const item = { kind: 'project' as const, id: 'p1', projectId: null, label: 'Project' }
    const added = addPinToList(addPinToList([], item), { ...item, label: 'Renamed' })
    expect(added).toHaveLength(1)
    expect(added[0].label).toBe('Renamed')
  })

  it('caps at 20', () => {
    let items: ReturnType<typeof addPinToList> = []
    for (let i = 0; i < 25; i += 1) {
      items = addPinToList(items, { kind: 'project', id: `p${i}`, projectId: null, label: `P${i}` })
    }
    expect(items).toHaveLength(PIN_CAP)
    expect(items[0].id).toBe('p5')
  })

  it('moves items up and down', () => {
    const items = [
      { kind: 'project' as const, id: 'a', projectId: null, label: 'A', ts: 1 },
      { kind: 'project' as const, id: 'b', projectId: null, label: 'B', ts: 2 },
    ]
    const moved = movePinInList(items, 'project', 'b', 'up')
    expect(moved.map((i) => i.id)).toEqual(['b', 'a'])
    expect(movePinInList(moved, 'project', 'b', 'up')).toEqual(moved)
  })

  it('tolerates corrupt JSON', () => {
    const storage = makeStorage()
    storage.setItem('nexum.sidebar.pins.a:b', '{not json')
    expect(readPins(storage, { userId: 'a', workspaceId: 'b' })).toEqual([])
  })

  it('isolates workspaces', () => {
    const storage = makeStorage()
    addPin(storage, { userId: 'u', workspaceId: 'w1' }, { kind: 'project', id: 'p1', projectId: null, label: 'P1' })
    expect(readPins(storage, { userId: 'u', workspaceId: 'w2' })).toEqual([])
    expect(readPins(storage, { userId: 'u', workspaceId: 'w1' })).toHaveLength(1)
  })

  it('normalizes invalid entries', () => {
    expect(normalizePins([{ kind: 'project', id: 'p1' }])).toEqual([])
    expect(normalizePins('nope')).toEqual([])
  })

  it('storage round trips', () => {
    const storage = makeStorage()
    const scope = { userId: 'u', workspaceId: 'w' }
    writePins(storage, scope, [{ kind: 'finding', id: 'f1', projectId: 'p1', label: 'F', ts: 5 }])
    expect(readPins(storage, scope)[0].id).toBe('f1')
    removePin(storage, scope, 'finding', 'f1')
    expect(readPins(storage, scope)).toEqual([])
  })
})

describe('recents', () => {
  it('pushes to the top and dedupes', () => {
    const item = { kind: 'record' as const, id: 'R-1', projectId: 'p1', label: 'Record' }
    const first = pushRecentToList([], item)
    const second = pushRecentToList(first, { kind: 'record', id: 'R-2', projectId: 'p1', label: 'R2' })
    const dup = pushRecentToList(second, { ...item, label: 'Updated' })
    expect(dup.map((i) => i.id)).toEqual(['R-1', 'R-2'])
    expect(dup[0].label).toBe('Updated')
  })

  it('caps at 12', () => {
    let items: ReturnType<typeof pushRecentToList> = []
    for (let i = 0; i < 15; i += 1) {
      items = pushRecentToList(items, { kind: 'project', id: `p${i}`, projectId: null, label: `P${i}` })
    }
    expect(items).toHaveLength(RECENT_CAP)
    expect(items[0].id).toBe('p14')
  })

  it('clears', () => {
    expect(clearRecentsList()).toEqual([])
  })

  it('tolerates corrupt JSON', () => {
    const storage = makeStorage()
    storage.setItem('nexum.sidebar.recents.u:w', '{bad')
    expect(readRecents(storage, { userId: 'u', workspaceId: 'w' })).toEqual([])
  })

  it('isolates workspaces', () => {
    const storage = makeStorage()
    pushRecent(storage, { userId: 'u', workspaceId: 'w1' }, { kind: 'project', id: 'p1', projectId: null, label: 'P1' })
    expect(readRecents(storage, { userId: 'u', workspaceId: 'w2' })).toEqual([])
  })

  it('storage round trips', () => {
    const storage = makeStorage()
    const scope = { userId: 'u', workspaceId: 'w' }
    pushRecent(storage, scope, { kind: 'document', id: 'd1', projectId: 'p1', label: 'Doc' })
    expect(readRecents(storage, scope)).toHaveLength(1)
    clearRecents(storage, scope)
    expect(readRecents(storage, scope)).toEqual([])
  })
})

describe('sections', () => {
  it('defaults and tolerates corrupt JSON', () => {
    const storage = makeStorage()
    storage.setItem('nexum.sidebar.sections', '{bad')
    const state = readSectionState(storage)
    expect(state.pinned).toBe(true)
    expect(state.projects).toBe(true)
    expect(state.recents).toBe(true)
  })

  it('normalizes partial state', () => {
    expect(normalizeSectionState({ pinned: false })).toEqual({ pinned: false, projects: true, recents: true })
  })
})
