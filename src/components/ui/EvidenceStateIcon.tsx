import { AlertTriangle, Check, HelpCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { EvidenceState } from '@/types'

/**
 * One icon per evidence state so colour is never the only cue.
 * verified = check, partial = half-filled circle, conflicting = alert triangle,
 * unknown = question mark.
 */
export function EvidenceStateIcon({
  state,
  className,
}: {
  state: EvidenceState
  className?: string
}) {
  const classes = cn('h-3 w-3 shrink-0', className)

  if (state === 'verified') {
    return <Check aria-hidden className={classes} strokeWidth={2.5} />
  }

  if (state === 'conflicting') {
    return <AlertTriangle aria-hidden className={classes} />
  }

  if (state === 'unknown') {
    return <HelpCircle aria-hidden className={classes} />
  }

  return (
    <svg aria-hidden viewBox="0 0 12 12" className={classes} fill="none">
      <circle cx="6" cy="6" r="4.6" stroke="currentColor" strokeWidth="1.2" />
      <path d="M6 1.4a4.6 4.6 0 0 1 0 9.2Z" fill="currentColor" />
    </svg>
  )
}
