import { type ComponentType, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { AmbientField } from '@/components/brand/AmbientField'
import { Illustration, type IllustrationName } from '@/components/ui/illustrations'
import { isHeroRoute, useAmbience } from '@/lib/ambience'
import { cn } from '@/lib/utils'

interface EmptyStateProps {
  icon?: ComponentType<{ className?: string }>
  /** Line-art illustration; takes precedence over the icon tile. */
  illustration?: IllustrationName
  title: string
  description?: string
  action?: ReactNode
  className?: string
}

export function EmptyState({
  icon: Icon,
  illustration,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  const { pathname } = useLocation()
  const [ambience] = useAmbience()
  // Exactly one canvas per page: hero routes already have the header band, so
  // their empty states use the cheap CSS aurora instead.
  const showCanvas = ambience !== 'off' && !isHeroRoute(pathname)

  return (
    <div
      className={cn(
        'relative flex flex-col items-center justify-center gap-3 overflow-hidden rounded-lg border border-dashed border-border bg-surface px-6 py-12 text-center',
        className,
      )}
    >
      {ambience !== 'off' && <div aria-hidden className="aurora absolute inset-0 opacity-60" />}
      {showCanvas && <AmbientField variant="empty" mask="radial" className="opacity-80" />}
      <div className="relative z-10 flex flex-col items-center gap-3">
        {illustration ? (
          <div className="text-primary opacity-80">
            <Illustration name={illustration} />
          </div>
        ) : Icon ? (
          <div className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface-2 text-text-faint">
            <Icon className="h-5 w-5" />
          </div>
        ) : null}
        <div className="space-y-1">
          <p className="text-sm font-medium text-text">{title}</p>
          {description && (
            <p className="mx-auto max-w-sm text-sm text-text-muted">{description}</p>
          )}
        </div>
        {action}
      </div>
    </div>
  )
}