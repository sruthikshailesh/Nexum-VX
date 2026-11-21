import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { brand } from '@/lib/brand'
import { cn } from '@/lib/utils'

export type AuthMode = 'signin' | 'signup'

interface AuthCardProps {
  mode?: AuthMode
  showTabs?: boolean
  children: ReactNode
}

const TABS: { mode: AuthMode; label: string; to: string }[] = [
  { mode: 'signin', label: 'Sign in', to: '/login' },
  { mode: 'signup', label: 'Create account', to: '/signup' },
]

export function AuthCard({ mode = 'signin', showTabs = true, children }: AuthCardProps) {
  const location = useLocation()

  return (
    <div className="relative animate-fade-up">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-16 -top-4 h-10 rounded-full bg-primary-soft blur-2xl"
      />

      <div className="relative overflow-hidden rounded-2xl border border-border bg-surface shadow-glow-primary">
        <div
          aria-hidden
          className="absolute inset-x-12 top-0 h-px bg-gradient-to-r from-transparent via-primary to-transparent"
        />

        <div className="p-6 sm:p-8">
          {showTabs && (
            <nav
              aria-label="Authentication"
              className="relative mb-6 grid grid-cols-2 border-b border-border"
            >
              {TABS.map((tab) => (
                <Link
                  key={tab.mode}
                  to={tab.to}
                  state={location.state}
                  aria-current={mode === tab.mode ? 'page' : undefined}
                  className={cn(
                    'rounded-t-md px-2 py-2.5 text-center text-sm font-medium transition-colors',
                    mode === tab.mode ? 'text-text' : 'text-muted hover:text-text',
                  )}
                >
                  {tab.label}
                </Link>
              ))}
              <span
                aria-hidden
                className={cn(
                  'absolute -bottom-px left-0 h-0.5 w-1/2 rounded-full bg-primary transition-transform duration-300',
                  mode === 'signup' && 'translate-x-full',
                )}
              />
            </nav>
          )}

          {children}
        </div>

        <div className="border-t border-border px-6 py-4 text-center sm:px-8">
          <p className="text-xs text-muted">{brand.footer}</p>
          <p className="mt-1.5 flex items-center justify-center gap-3 text-xs text-muted">
            <span title="Coming soon">Terms</span>
            <span aria-hidden>·</span>
            <span title="Coming soon">Privacy</span>
          </p>
        </div>
      </div>
    </div>
  )
}
