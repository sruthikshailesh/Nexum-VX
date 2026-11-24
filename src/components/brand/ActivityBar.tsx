import { useEffect, useState } from 'react'
import { subscribeActivity } from '@/lib/activity'
import { cn } from '@/lib/utils'

/** Thin purple-to-gold sweep while an analysis, upload or generation runs. */
export function ActivityBar() {
  const [active, setActive] = useState(0)

  useEffect(() => subscribeActivity(setActive), [])

  return (
    <div
      aria-hidden
      className={cn(
        'pointer-events-none fixed inset-x-0 top-0 z-toast h-0.5 transition-opacity duration-180',
        active > 0 ? 'opacity-100' : 'opacity-0',
      )}
    >
      <div
        className={cn(
          'h-full w-full bg-[linear-gradient(90deg,var(--primary),var(--gold),var(--primary))] bg-[length:200%_100%]',
          active > 0 && 'animate-activity-sweep',
        )}
      />
    </div>
  )
}
