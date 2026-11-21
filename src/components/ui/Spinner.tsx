import { cn } from '@/lib/utils'

export type SpinnerSize = 'sm' | 'md' | 'lg'

const SIZE_CLASSES: Record<SpinnerSize, string> = {
  sm: 'h-4 w-4 border',
  md: 'h-5 w-5 border-2',
  lg: 'h-8 w-8 border-2',
}

interface SpinnerProps {
  size?: SpinnerSize
  label?: string
  className?: string
}

export function Spinner({ size = 'md', label = 'Loading', className }: SpinnerProps) {
  return (
    <span role="status">
      <span
        aria-hidden
        className={cn(
          'inline-block animate-spin rounded-full border-current border-t-transparent',
          SIZE_CLASSES[size],
          className,
        )}
      />
      <span className="sr-only">{label}</span>
    </span>
  )
}
