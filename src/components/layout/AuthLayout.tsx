import type { ReactNode } from 'react'
import { BrandPanel } from '@/components/auth/BrandPanel'
import { Logo } from '@/components/brand/Logo'

interface AuthLayoutProps {
  children: ReactNode
}

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="min-h-screen bg-bg lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(420px,0.95fr)]">
      <BrandPanel />

      <div className="relative flex min-h-screen flex-col overflow-hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(55% 40% at 75% 0%, var(--primary-soft), transparent 70%)',
          }}
        />

        <header className="relative z-sticky flex items-center justify-center px-6 pt-8 lg:hidden">
          <Logo size="sm" />
        </header>

        <main className="relative z-sticky flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
          <div className="w-full max-w-[420px]">{children}</div>
        </main>
      </div>
    </div>
  )
}
