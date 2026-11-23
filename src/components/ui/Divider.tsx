import { cn } from '@/lib/utils'

interface DividerProps {
  orientation?: 'horizontal' | 'vertical'
  label?: string
  className?: string
}

export function Divider({ orientation = 'horizontal', label, className }: DividerProps) {
  if (orientation === 'vertical') {
    return <span aria-hidden className={cn('block w-px self-stretch bg-border', className)} />
  }

  if (label) {
    return (
      <div className={cn('flex items-center gap-3', className)}>
        <span className="h-px flex-1 bg-border" />
        <span className="eyebrow">{label}</span>
        <span className="h-px flex-1 bg-border" />
      </div>
    )
  }

  return <div role="separator" className={cn('h-px w-full bg-border', className)} />
}
