import { brand } from '@/lib/brand'
import { cn } from '@/lib/utils'

type LogoSize = 'sm' | 'md' | 'lg'

interface LogoProps {
  size?: LogoSize
  showCaption?: boolean
  className?: string
}

const SIZES: Record<LogoSize, { mark: number; wordmark: string; caption: string; gap: string }> = {
  sm: { mark: 28, wordmark: 'text-xs', caption: 'text-[9px]', gap: 'gap-2.5' },
  md: { mark: 36, wordmark: 'text-sm', caption: 'text-[10px]', gap: 'gap-3' },
  lg: { mark: 48, wordmark: 'text-lg', caption: 'text-[11px]', gap: 'gap-3.5' },
}

/**
 * The NEXUM mark: two vertical strokes joined by a diagonal, with one gold
 * node where the diagonal crosses. Strokes use the purple action token.
 */
export function Logo({ size = 'md', showCaption = true, className }: LogoProps) {
  const dimensions = SIZES[size]

  return (
    <span className={cn('inline-flex items-center', dimensions.gap, className)}>
      <svg
        aria-hidden
        width={dimensions.mark}
        height={dimensions.mark}
        viewBox="0 0 32 32"
        fill="none"
        className="shrink-0 text-primary"
      >
        <path
          d="M8 25V7L24 25V7"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="16" cy="16" r="2.4" className="fill-accent" />
      </svg>

      <span className="flex min-w-0 flex-col">
        <span
          className={cn(
            'font-semibold uppercase leading-none tracking-[0.32em] text-text',
            dimensions.wordmark,
          )}
        >
          {brand.name}
        </span>
        {showCaption && (
          <span
            className={cn(
              'mt-1 uppercase leading-none tracking-[0.18em] text-muted',
              dimensions.caption,
            )}
          >
            {brand.caption}
          </span>
        )}
      </span>
    </span>
  )
}
