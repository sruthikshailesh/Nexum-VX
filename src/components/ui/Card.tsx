import { ArrowRight } from 'lucide-react'
import type { HTMLAttributes, KeyboardEvent, PointerEvent as ReactPointerEvent, ReactNode } from 'react'
import { cn } from '@/lib/utils'

const HOVER_CAPABLE =
  typeof window !== 'undefined' && window.matchMedia('(hover: hover)').matches

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /** Hover border, 1px lift and a sliding arrow for clickable cards. */
  interactive?: boolean
  /** Hide the arrow even when interactive. */
  hideArrow?: boolean
}

export function Card({
  className,
  interactive = false,
  hideArrow = false,
  children,
  onPointerMove,
  ...props
}: CardProps) {
  const clickable = interactive && typeof props.onClick === 'function'

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    onPointerMove?.(event)

    if (!interactive || !HOVER_CAPABLE) return

    const rect = event.currentTarget.getBoundingClientRect()
    event.currentTarget.style.setProperty('--spot-x', `${event.clientX - rect.left}px`)
    event.currentTarget.style.setProperty('--spot-y', `${event.clientY - rect.top}px`)
  }

  return (
    <div
      onPointerMove={handlePointerMove}
      role={clickable ? 'button' : undefined}
      tabIndex={clickable ? 0 : undefined}
      onKeyDown={
        clickable
          ? (event: KeyboardEvent<HTMLDivElement>) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                event.currentTarget.click()
              }
            }
          : undefined
      }
      className={cn(
        'card-hairline relative rounded-lg border border-border bg-surface shadow-e1',
        interactive &&
          'card-spotlight group cursor-pointer transition-[border-color,transform,box-shadow] duration-180 ease-nexum motion-lift hover:-translate-y-px hover:border-primary-border hover:shadow-e2',
        className,
      )}
      {...props}
    >
      {children}
      {interactive && !hideArrow && (
        <ArrowRight
          aria-hidden
          className="pointer-events-none absolute right-4 top-4 h-4 w-4 text-text-faint transition-[transform,color] duration-180 ease-nexum group-hover:translate-x-0.5 group-hover:text-primary"
        />
      )}
    </div>
  )
}

export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col gap-1 p-5 pb-0', className)} {...props} />
}

export function CardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={cn('text-h3 font-semibold text-text', className)} {...props} />
}

export function CardDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('line-clamp-2 text-sm text-text-muted', className)} {...props} />
}

export function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-5', className)} {...props} />
}

export function CardFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-3 border-t border-border px-5 py-4',
        className,
      )}
      {...props}
    />
  )
}

/** Small labelled block used inside cards and rails. */
export function MetaItem({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="eyebrow">{label}</p>
      <div className="mt-1 truncate text-sm text-text">{value}</div>
    </div>
  )
}
