import type { ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { cn } from '@/lib/utils'

interface PageTransitionProps {
  children: ReactNode
  className?: string
}

/** Fade and 8px rise whenever the route changes. Motion is token-driven. */
export function PageTransition({ children, className }: PageTransitionProps) {
  const { pathname } = useLocation()

  return (
    <div key={pathname} className={cn('page-transition', className)}>
      {children}
    </div>
  )
}
