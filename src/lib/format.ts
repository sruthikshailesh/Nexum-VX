/**
 * Shared display formatting. Every number, date and relative time in the app
 * goes through here so precision, padding and wording stay consistent.
 */

const dateFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })
const shortDateFormatter = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
})
const countFormatter = new Intl.NumberFormat(undefined)
const relativeFormatter = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })

/** 1234 -> "1,234" (locale aware). */
export function formatCount(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '0'
  }

  return countFormatter.format(value)
}

/** Zero-padded counters for refs and list markers: 3 -> "03". */
export function padCount(value: number, width = 2): string {
  if (!Number.isFinite(value)) {
    return ''.padStart(width, '0')
  }

  return Math.trunc(Math.abs(value)).toString().padStart(width, '0')
}

/** "3 min ago", "2 days ago" — Intl based, falling back to a short date. */
export function relativeTime(value: string | Date | null | undefined): string {
  if (!value) {
    return ''
  }

  const then = value instanceof Date ? value.getTime() : new Date(value).getTime()

  if (Number.isNaN(then)) {
    return ''
  }

  const seconds = Math.round((then - Date.now()) / 1000)
  const absolute = Math.abs(seconds)

  if (absolute < 45) {
    return 'just now'
  }

  if (absolute < 60 * 60) {
    return relativeFormatter.format(Math.round(seconds / 60), 'minute')
  }

  if (absolute < 60 * 60 * 24) {
    return relativeFormatter.format(Math.round(seconds / (60 * 60)), 'hour')
  }

  if (absolute < 60 * 60 * 24 * 30) {
    return relativeFormatter.format(Math.round(seconds / (60 * 60 * 24)), 'day')
  }

  if (absolute < 60 * 60 * 24 * 365) {
    return relativeFormatter.format(Math.round(seconds / (60 * 60 * 24 * 30)), 'month')
  }

  return relativeFormatter.format(Math.round(seconds / (60 * 60 * 24 * 365)), 'year')
}

/** "Nov 23" — compact date for dense rows. */
export function shortDate(value: string | Date | null | undefined): string {
  if (!value) {
    return '—'
  }

  const date = value instanceof Date ? value : new Date(value)

  if (Number.isNaN(date.getTime())) {
    return '—'
  }

  return shortDateFormatter.format(date)
}

export function formatDate(value: string): string {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return '—'
  }

  return dateFormatter.format(date)
}

/** Backwards-compatible alias used by older components. */
export function formatRelativeTime(value: string | null | undefined): string {
  return relativeTime(value)
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) {
    return '—'
  }

  if (bytes < 1024) {
    return `${bytes} B`
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
