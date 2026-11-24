const DAY_MS = 24 * 60 * 60 * 1000

export const MONTHLY_MONTH_CAP = 18

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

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

export interface HeatMonth {
  /** `YYYY-MM` (UTC). */
  start: string
  count: number
}

export interface MonthlyHeatmap {
  months: HeatMonth[]
  /** Inputs without a usable date; excluded from the buckets. */
  undated: number
  /** Total dated entries inside the window. */
  total: number
}

export type HeatUnit = 'week' | 'month'

export interface ActivityHeatmap {
  /** The default unit: weeks only when the recent window has activity. */
  unit: HeatUnit
  recent: boolean
  weekly: Heatmap
  monthly: MonthlyHeatmap
  total: number
  undated: number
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

function isBlank(value: string | Date | null | undefined): boolean {
  return value === null || value === undefined || value === ''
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
    if (isBlank(value)) {
      undated += 1
      continue
    }

    const time = parseDate(value as string | Date)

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

function monthIndex(date: Date): number {
  return date.getUTCFullYear() * 12 + date.getUTCMonth()
}

function monthStart(index: number): string {
  const year = Math.floor(index / 12)
  const month = index - year * 12
  return `${String(year).padStart(4, '0')}-${String(month + 1).padStart(2, '0')}`
}

/** Human label for a `YYYY-MM` bucket start. */
export function monthLabel(start: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(start)
  if (!match) return start
  const name = MONTH_NAMES[Number(match[2]) - 1]
  return name ? `${name} ${match[1]}` : start
}

/**
 * Buckets dated entries by calendar month, from the earliest to the latest
 * dated entry. When that span exceeds `maxMonths`, only the most recent months
 * are shown. Undated entries are counted separately and never bucketed.
 */
export function buildMonthlyHeatmap(
  dates: Array<string | Date | null | undefined>,
  maxMonths = MONTHLY_MONTH_CAP,
): MonthlyHeatmap {
  const indexes: number[] = []
  let undated = 0

  for (const value of dates) {
    if (isBlank(value)) {
      undated += 1
      continue
    }

    const time = parseDate(value as string | Date)

    if (time === null) {
      undated += 1
      continue
    }

    indexes.push(monthIndex(new Date(time)))
  }

  if (indexes.length === 0) {
    return { months: [], undated, total: 0 }
  }

  const last = Math.max(...indexes)
  const first = Math.min(...indexes)
  const limit = Math.max(1, Math.floor(maxMonths))
  const start = Math.max(first, last - (limit - 1))

  const counts = new Map<number, number>()
  for (const index of indexes) {
    if (index < start) continue
    counts.set(index, (counts.get(index) ?? 0) + 1)
  }

  const months: HeatMonth[] = []
  let total = 0

  for (let index = start; index <= last; index += 1) {
    const count = counts.get(index) ?? 0
    total += count
    months.push({ start: monthStart(index), count })
  }

  return { months, undated, total }
}

/**
 * The dashboard's default: the last 12 weeks when they contain any dated
 * activity, otherwise the project's full monthly range (most recent 18 months).
 */
export function buildActivityHeatmap(
  dates: Array<string | Date | null | undefined>,
  now: Date = new Date(),
  weeks = 12,
  maxMonths = MONTHLY_MONTH_CAP,
): ActivityHeatmap {
  const weekly = buildHeatmap(dates, now, weeks)
  const monthly = buildMonthlyHeatmap(dates, maxMonths)
  const recent = weekly.total > 0
  // With no dated entries at all there is nothing to bucket, so keep the
  // weekly grid as the neutral default.
  const unit: HeatUnit = recent || monthly.months.length === 0 ? 'week' : 'month'

  return {
    unit,
    recent,
    weekly,
    monthly,
    total: unit === 'week' ? weekly.total : monthly.total,
    undated: weekly.undated,
  }
}
