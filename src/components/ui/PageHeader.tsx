import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface PageHeaderProps {
  eyebrow?: string
  title: string
  description?: string
  actions?: ReactNode
  className?: string
}

export function PageHeader({ eyebrow, title, description, actions, className }: PageHeaderProps) {
  return (
    <header className={cn('flex flex-wrap items-start justify-between gap-4', className)}>
      <div className="min-w-0 space-y-1.5">
        {eyebrow && <p className="eyebrow text-gold">{eyebrow}</p>}
        <h1 className="text-h1 font-semibold tracking-tight text-text">{title}</h1>
        <span aria-hidden className="gold-rule" />
        {description && (
          <p className="max-w-2xl text-sm text-text-muted">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}

interface SectionHeaderProps {
  eyebrow?: string
  title: string
  description?: string
  actions?: ReactNode
  className?: string
}

export function SectionHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
}: SectionHeaderProps) {
  return (
    <div className={cn('flex flex-wrap items-end justify-between gap-3', className)}>
      <div className="min-w-0 space-y-1">
        {eyebrow && (
          <p className="eyebrow flex items-center gap-1.5">
            <span aria-hidden className="h-1.5 w-1.5 rotate-45 rounded-[1px] bg-gold" />
            {eyebrow}
          </p>
        )}
        <h2 className="text-h3 font-semibold text-text">{title}</h2>
        {description && <p className="max-w-2xl text-small text-text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
