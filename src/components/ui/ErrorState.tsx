import { AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/utils'

interface ErrorStateProps {
  title?: string
  message: string
  onRetry: () => void
  className?: string
}

export function ErrorState({ title = 'Could not load this section', message, onRetry, className }: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center gap-3 rounded-xl border border-border bg-surface px-6 py-8 text-center',
        className,
      )}
    >
      <AlertCircle aria-hidden className="h-5 w-5 text-evidence-conflicting" />
      <div className="space-y-1">
        <p className="text-sm font-medium text-text">{title}</p>
        <p className="mx-auto max-w-md text-sm text-muted">{message}</p>
      </div>
      <Button variant="secondary" size="sm" onClick={onRetry}>
        Retry
      </Button>
    </div>
  )
}
