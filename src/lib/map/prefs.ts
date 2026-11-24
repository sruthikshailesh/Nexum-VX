const KEY = 'nexum.map.findingRelations'

type ReadableStorage = Pick<Storage, 'getItem'>
type WritableStorage = Pick<Storage, 'getItem' | 'setItem'>

/** Finding relations are shown by default and remembered per browser. */
export function readShowFindingRelations(storage: ReadableStorage): boolean {
  try {
    return storage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
}

export function writeShowFindingRelations(storage: WritableStorage, value: boolean): void {
  try {
    storage.setItem(KEY, value ? 'on' : 'off')
  } catch {
    // Privacy mode: the toggle still works for this session.
  }
}
