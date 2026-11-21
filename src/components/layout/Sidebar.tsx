import { NavLink } from 'react-router-dom'
import { Wordmark } from '@/components/layout/Wordmark'
import { navItems } from '@/lib/navigation'
import { cn } from '@/lib/utils'

export function Sidebar() {
  return (
    <aside className="fixed inset-y-0 left-0 z-40 flex w-16 flex-col border-r border-border bg-surface lg:w-60">
      <div className="flex h-16 items-center justify-center border-b border-border lg:justify-start lg:px-5">
        <NavLink to="/" aria-label="NEXUM dashboard" className="rounded-lg">
          <Wordmark textClassName="hidden lg:inline" />
        </NavLink>
      </div>

      <nav aria-label="Main navigation" className="flex flex-1 flex-col gap-1 p-3">
        {navItems.map((item) => {
          const Icon = item.icon

          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              aria-label={item.label}
              title={item.label}
              className={({ isActive }) =>
                cn(
                  'relative flex items-center justify-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors lg:justify-start',
                  isActive
                    ? 'bg-surface-2 text-primary'
                    : 'text-muted hover:bg-surface-2 hover:text-text',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    aria-hidden
                    className={cn(
                      'absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full bg-primary transition-opacity',
                      isActive ? 'opacity-100' : 'opacity-0',
                    )}
                  />
                  <Icon aria-hidden className="h-4 w-4 shrink-0" />
                  <span className="hidden lg:inline">{item.label}</span>
                </>
              )}
            </NavLink>
          )
        })}
      </nav>
    </aside>
  )
}
