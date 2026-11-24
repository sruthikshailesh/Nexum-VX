export type HeatmapWindow = 'recent' | 'full'

const KEY = 'nexum.heatmap.window'

type ReadableStorage = Pick<Storage, 'getItem'>
type WritableStorage = Pick<Storage, 'getItem' | 'setItem'>

/** The user's remembered range choice, or null to follow the data default. */
export function readHeatmapWindow(storage: ReadableStorage): HeatmapWindow | null {
  try {
    const value = storage.getItem(KEY)
    return value === 'recent' || value === 'full' ? value : null
  } catch {
    return null
  }
}

export function writeHeatmapWindow(storage: WritableStorage, value: HeatmapWindow): void {
  try {
    storage.setItem(KEY, value)
  } catch {
    // Privacy mode: the default rule still applies.
  }
}
