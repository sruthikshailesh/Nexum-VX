const DAY_MS = 24 * 60 * 60 * 1000

export interface HeatWeek {
  /** ISO date (UTC) of the Monday that starts the week. */
  start: string
  count: number
}

export interface Heatmap {
  weeks: HeatWeek[]
  /** Inputs without a usable date; excluded from the buckets. */
  undated: number
  /** Total dated entries inside the window. */
  total: number
}

/** UTC midnight on the Monday of the given date's week. */
export function startOfWeek(date: Date): Date {
  const utc = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  const day = new Date(utc).getUTCDay()
  const offset = (day + 6) % 7
  return new Date(utc - offset * DAY_MS)
}

function parseDate(value: string | Date): number | null {
  const time = value instanceof Date ? value.getTime() : new Date(value).getTime()
  return Number.isNaN(time) ? null : time
}

/**
 * Buckets dated entries into `weeks` consecutive Monday-start weeks ending with
 * the week containing `now`. Entries without a date are counted separately and
 * never appear in a bucket.
 */
export function buildHeatmap(
  dates: Array<string | Date | null | undefined>,
  now: Date = new Date(),
  weeks = 12,
): Heatmap {
  const weekCount = Math.max(1, Math.floor(weeks))
  const currentWeek = startOfWeek(now)
  const firstWeek = currentWeek.getTime() - (weekCount - 1) * 7 * DAY_MS
  const index = new Map<number, number>()

  for (let i = 0; i < weekCount; i += 1) {
    index.set(firstWeek + i * 7 * DAY_MS, i)
  }

  const buckets: HeatWeek[] = Array.from({ length: weekCount }, (_, i) => ({
    start: new Date(firstWeek + i * 7 * DAY_MS).toISOString().slice(0, 10),
    count: 0,
  }))

  let undated = 0
  let total = 0

  for (const value of dates) {
    if (value === null || value === undefined || value === '') {
      undated += 1
      continue
    }

    const time = parseDate(value)

    if (time === null) {
      undated += 1
      continue
    }

    const bucketStart = startOfWeek(new Date(time)).getTime()
    const slot = index.get(bucketStart)

    if (slot !== undefined) {
      buckets[slot].count += 1
      total += 1
    } else if (bucketStart > currentWeek.getTime()) {
      buckets[weekCount - 1].count += 1
      total += 1
    }
  }

  return { weeks: buckets, undated, total }
}
