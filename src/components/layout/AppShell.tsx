import { useCallback, useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { ActivityBar } from '@/components/brand/ActivityBar'
import { AmbientLayer, HeroBand } from '@/components/brand/HeroBand'
import { SparkleBurst } from '@/components/brand/SparkleBurst'
import { Sidebar } from '@/components/layout/Sidebar'
import { Topbar } from '@/components/layout/Topbar'
import { PageTransition } from '@/components/ui/PageTransition'
import { isHeroRoute, useAmbience } from '@/lib/ambience'

const SIDEBAR_COLLAPSED_KEY = 'nexum.sidebarCollapsed'

function readInitialCollapsed(): boolean {
  try {
    const stored = window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY)
    if (stored === '1') return true
    if (stored === '0') return false
  } catch {
    // ignore privacy mode
  }

  // No explicit choice yet: compact on narrower desktops, roomy from 1280 up.
  return window.innerWidth < 1280
}

export function AppShell() {
  const { pathname } = useLocation()
  const [ambience] = useAmbience()
  const hero = isHeroRoute(pathname)
  const [collapsed, setCollapsed] = useState<boolean>(readInitialCollapsed)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? '1' : '0')
    } catch {
      // ignore
    }
  }, [collapsed])

  const toggleCollapsed = useCallback(() => setCollapsed((value) => !value), [])
  const openMobile = useCallback(() => setMobileOpen(true), [])
  const closeMobile = useCallback(() => setMobileOpen(false), [])

  return (
    <div className="shell-canvas relative min-h-screen bg-bg">
      <Sidebar
        collapsed={collapsed}
        onToggleCollapsed={toggleCollapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={closeMobile}
        onOpenCommandPalette={() => setPaletteOpen(true)}
      />
      <ActivityBar />
      <SparkleBurst />

      <div
        className={
          collapsed
            ? 'relative z-sticky flex min-h-screen flex-col pl-[72px] transition-[padding] duration-280 ease-nexum max-lg:pl-0'
            : 'relative z-sticky flex min-h-screen flex-col pl-[280px] transition-[padding] duration-280 ease-nexum max-lg:pl-0'
        }
      >
        <Topbar onMenuClick={openMobile} paletteOpen={paletteOpen} setPaletteOpen={setPaletteOpen} />
        <main className="relative mx-auto w-full max-w-[1440px] flex-1 px-4 py-8 sm:px-6 lg:px-8">
          {hero && ambience !== 'off' && <HeroBand threads={ambience === 'rich'} />}
          {ambience === 'rich' && pathname === '/' && <AmbientLayer />}
          <PageTransition>
            <Outlet />
          </PageTransition>
        </main>
      </div>

      {/* Mobile overlay backdrop */}
      {mobileOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={closeMobile}
          className="fixed inset-0 z-sidebar bg-scrim backdrop-blur-[2px] lg:hidden"
        />
      )}
    </div>
  )
}
