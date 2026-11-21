import { cn } from '@/lib/utils'

interface WordmarkProps {
  textClassName?: string
}

export function Wordmark({ textClassName }: WordmarkProps) {
  return (
    <span className="flex items-center gap-2.5">
      <span
        aria-hidden
        className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-accent bg-surface-2 font-mono text-sm font-medium text-accent"
      >
        N
        <span className="absolute right-1 top-1 h-1 w-1 rounded-full bg-accent" />
      </span>
      <span
        className={cn(
          'text-sm font-semibold tracking-[0.22em] text-text',
          textClassName ?? 'inline',
        )}
      >
        NEXUM
      </span>
    </span>
  )
}
