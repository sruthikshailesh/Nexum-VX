import { useCallback, useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { ActivityBar } from '@/components/brand/ActivityBar'
import { AmbientLayer, HeroBand } from '@/components/brand/HeroBand'
import { SparkleBurst } from '@/components/brand/SparkleBurst'
import { Sidebar } from '@/components/layout/Sidebar'
import { Topbar } from '@/components/layout/Topbar'
import { PageTransition } from '@/components/ui/PageTransition'
import { useScrollLock } from '@/hooks/useScrollLock'
import { isHeroRoute, useAmbience } from '@/lib/ambience'
import { resetScrollLocksIfOrphaned } from '@/lib/scrollLock'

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

  // The mobile navigation drawer covers the page, so it stops it scrolling.
  useScrollLock(mobileOpen, 'mobile-sidebar')

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? '1' : '0')
    } catch {
      // ignore
    }
  }, [collapsed])

  // Safety net: an overlay that vanished with a route change (Back button,
  // navigation, an error) must never leave the viewport locked.
  useEffect(() => {
    resetScrollLocksIfOrphaned()
  }, [pathname])

  const toggleCollapsed = useCallback(() => setCollapsed((value) => !value), [])
  const openMobile = useCallback(() => setMobileOpen(true), [])
  const closeMobile = useCallback(() => setMobileOpen(false), [])

  return (
    <div className="shell-canvas relative min-h-[100dvh] bg-bg">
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
            ? 'relative z-sticky flex min-h-[100dvh] min-w-0 flex-col pl-[72px] transition-[padding] duration-280 ease-nexum max-lg:pl-0'
            : 'relative z-sticky flex min-h-[100dvh] min-w-0 flex-col pl-[280px] transition-[padding] duration-280 ease-nexum max-lg:pl-0'
        }
      >
        <Topbar onMenuClick={openMobile} paletteOpen={paletteOpen} setPaletteOpen={setPaletteOpen} />
        <main
          // The document is the primary scroller; this keeps keyboard scrolling
          // (Space, PageDown, End, arrows) working after a click on the canvas.
          data-scroll-root
          tabIndex={-1}
          className="relative mx-auto min-h-0 min-w-0 w-full max-w-[1440px] flex-1 px-4 py-8 focus:outline-none sm:px-6 lg:px-8"
        >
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
