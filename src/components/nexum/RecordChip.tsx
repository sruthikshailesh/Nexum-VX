import { FileText } from 'lucide-react'
import { recordTypes } from '@/lib/record-types'
import { normaliseRef, refType } from '@/lib/refs'
import { cn } from '@/lib/utils'

interface RecordChipProps {
  refId: string
  onOpen?: (refId: string) => void
  known?: boolean
  className?: string
}

export function RecordChip({ refId, onOpen, known = true, className }: RecordChipProps) {
  const normalised = normaliseRef(refId)
  const type = refType(normalised)
  const meta = type ? recordTypes[type] : null
  const Icon = meta?.icon ?? FileText
  const label = type ? normalised : refId.trim()
  const interactive = Boolean(onOpen) && known && type !== null

  const classes = cn(
    'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[11px] leading-4',
    meta && known ? meta.chipClassName : 'border-border bg-surface-2 text-muted',
    className,
  )

  const content = (
    <>
      <Icon aria-hidden className="h-3 w-3 shrink-0" />
      <span>{label}</span>
    </>
  )

  if (!interactive) {
    return (
      <span className={classes} title={known ? undefined : 'Not part of this project'}>
        {content}
      </span>
    )
  }

  return (
    <button
      type="button"
      onClick={() => onOpen?.(normalised)}
      className={cn(classes, 'transition-colors hover:border-primary hover:text-primary')}
    >
      {content}
    </button>
  )
}
