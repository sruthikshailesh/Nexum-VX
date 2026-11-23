const dateFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })

export function formatDate(value: string): string {
  return dateFormatter.format(new Date(value))
}

export function formatRelativeTime(value: string | null | undefined): string {
  if (!value) {
    return ''
  }

  const then = new Date(value).getTime()

  if (Number.isNaN(then)) {
    return ''
  }

  const minutes = Math.round((Date.now() - then) / 60_000)

  if (minutes <= 0) {
    return 'just now'
  }

  if (minutes < 60) {
    return `${minutes} min ago`
  }

  const hours = Math.round(minutes / 60)

  if (hours < 24) {
    return `${hours} h ago`
  }

  const days = Math.round(hours / 24)

  if (days < 30) {
    return `${days} d ago`
  }

  return formatDate(value)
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
