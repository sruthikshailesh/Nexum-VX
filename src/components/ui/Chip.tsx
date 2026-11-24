import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type ChipVariant = 'neutral' | 'primary' | 'gold'

const VARIANT_CLASSES: Record<ChipVariant, string> = {
  neutral: 'border-border bg-surface-2 text-text-muted',
  primary: 'border-primary-border bg-primary-fill text-primary',
  gold: 'border-gold-border bg-gold-soft text-gold',
}

interface ChipProps {
  children: ReactNode
  variant?: ChipVariant
  selected?: boolean
  onClick?: () => void
  onRemove?: () => void
  removeLabel?: string
  icon?: ReactNode
  className?: string
}

export function Chip({
  children,
  variant = 'neutral',
  selected = false,
  onClick,
  onRemove,
  removeLabel = 'Remove',
  icon,
  className,
}: ChipProps) {
  const interactive = typeof onClick === 'function'

  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-small',
        VARIANT_CLASSES[variant],
        selected && 'border-primary-border bg-primary-fill text-primary ring-1 ring-gold-border',
        interactive &&
          'cursor-pointer transition-colors duration-120 hover:border-primary-border hover:text-text',
        className,
      )}
    >
      {interactive ? (
        <button type="button" onClick={onClick} className="inline-flex min-w-0 items-center gap-1.5">
          {icon}
          <span className="truncate">{children}</span>
        </button>
      ) : (
        <>
          {icon}
          <span className="truncate">{children}</span>
        </>
      )}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={removeLabel}
          className="-mr-1 rounded-full p-0.5 text-current opacity-70 transition-opacity hover:opacity-100"
        >
          <X aria-hidden className="h-3 w-3" />
        </button>
      )}
    </span>
  )
}
