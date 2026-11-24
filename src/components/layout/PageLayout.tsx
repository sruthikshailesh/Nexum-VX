import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * Page shell pieces.
 *
 * PageContainer caps content at 1440px inside the app shell.
 * PageGrid is a 12-column grid from 1280px up: main column 8, right rail 4.
 * Below 1280px the rail stacks under the main column.
 */

interface PageContainerProps {
  children: ReactNode
  className?: string
}

export function PageContainer({ children, className }: PageContainerProps) {
  return (
    <div className={cn('mx-auto w-full max-w-[1440px] space-y-6', className)}>{children}</div>
  )
}

interface PageGridProps {
  main: ReactNode
  rail?: ReactNode
  className?: string
  mainClassName?: string
}

export function PageGrid({ main, rail, className, mainClassName }: PageGridProps) {
  return (
    <div className={cn('grid grid-cols-1 gap-6 xl:grid-cols-12', className)}>
      <div className={cn('min-w-0 space-y-6', rail ? 'xl:col-span-8' : 'xl:col-span-12', mainClassName)}>
        {main}
      </div>
      {rail && <RightRail>{rail}</RightRail>}
    </div>
  )
}

export function RightRail({
  children,
  className,
  label = 'Overview details',
}: {
  children: ReactNode
  className?: string
  label?: string
}) {
  return (
    <aside aria-label={label} className={cn('min-w-0 space-y-6 xl:col-span-4', className)}>
      {children}
    </aside>
  )
}
