import { cn } from '@/lib/utils'

const WORDS = ['files', 'records', 'evidence', 'context']

interface RollingLoaderProps {
  className?: string
  label?: string
}

/** "loading" plus a vertically rolling word, now in a dusty-purple/gold treatment. */
export function RollingLoader({ className, label = 'loading' }: RollingLoaderProps) {
  return (
    <span
      role="status"
      aria-live="polite"
      className={cn('inline-flex items-center gap-1.5 text-sm leading-4 text-primary', className)}
    >
      <span>{label}</span>
      <span className="relative inline-block h-4 w-20 overflow-hidden align-middle">
        <span className="absolute inset-x-0 top-0 animate-roll-words motion-reduce:animate-none">
          {[...WORDS, ...WORDS].map((word, index) => (
            <span
              key={`${word}-${index}`}
              className="flex h-4 items-center text-primary"
              aria-hidden
            >
              {word}
            </span>
          ))}
        </span>
      </span>
      <span className="sr-only">{WORDS.join(', ')}</span>
    </span>
  )
}
