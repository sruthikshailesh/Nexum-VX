import { useEffect, useRef, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { HelpCircle, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { navItems, secondaryNavItems } from '@/lib/navigation'
import { StateLegend } from '@/components/nexum/StateLegend'
import { WorkspaceSwitcher } from '@/components/layout/WorkspaceSwitcher'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { Tooltip } from '@/components/ui/Tooltip'
import { formatCount } from '@/lib/format'
import { cn } from '@/lib/utils'

interface SidebarProps {
  collapsed: boolean
  onToggleCollapsed: () => void
  mobileOpen: boolean
  onCloseMobile: () => void
}

export function Sidebar({ collapsed, onToggleCollapsed, mobileOpen, onCloseMobile }: SidebarProps) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [aboutOpen, setAboutOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const desktopNavRef = useRef<HTMLElement>(null)
  const [indicatorTop, setIndicatorTop] = useState<number | null>(null)

  // Slide the gold active marker to whichever item is current.
  useEffect(() => {
    const nav = desktopNavRef.current
    const active = nav?.querySelector<HTMLElement>('a[aria-current="page"]')

    if (!nav || !active) {
      setIndicatorTop(null)
      return
    }

    setIndicatorTop(active.offsetTop + active.offsetHeight / 2)
  }, [pathname, collapsed])

  const renderLink = (label: string, to: string, isCollapsed: boolean, end = false) => {
    const item = [...navItems, ...secondaryNavItems].find((entry) => entry.to === to)
    const Icon = item?.icon ?? HelpCircle

    const link = (
      <NavLink
        to={to}
        end={end}
        onClick={onCloseMobile}
        aria-label={label}
        className={({ isActive }) =>
          cn(
            'relative flex h-9 w-full items-center rounded-sm text-sm font-medium transition-colors duration-120',
            isCollapsed ? 'justify-center' : 'gap-3 px-3',
            isActive
              ? 'bg-primary-fill text-primary'
              : 'text-text-muted hover:bg-surface-2 hover:text-text',
          )
        }
      >
        {({ isActive }) => (
          <>
            <Icon
              aria-hidden
              className={cn('h-4 w-4 shrink-0', isActive ? 'text-primary' : 'text-text-faint')}
            />
            {!isCollapsed && <span className="truncate">{label}</span>}
            {!isCollapsed && item?.badge ? (
              <span className="tabular ml-auto rounded-full bg-gold-soft px-2 py-0.5 text-micro font-semibold text-gold">
                {formatCount(item.badge)}
              </span>
            ) : null}
          </>
        )}
      </NavLink>
    )

    if (!isCollapsed) {
      return (
        <div key={to} className="w-full">
          {link}
        </div>
      )
    }

    return (
      <Tooltip key={to} content={label} side="right" triggerClassName="w-full">
        {link}
      </Tooltip>
    )
  }

  const content = (isCollapsed: boolean, showToggle: boolean, withIndicator: boolean) => (
    <div className="flex h-full flex-col">
      <div className={cn('flex h-16 items-center border-b border-border', isCollapsed ? 'justify-center px-2' : 'px-4')}>
        <button
          type="button"
          onClick={() => navigate('/')}
          className={cn('flex min-w-0 items-center gap-2.5 rounded-sm', !isCollapsed && 'flex-1')}
          aria-label="NEXUM home"
        >
          <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-gold-border bg-surface-2 font-mono text-sm font-medium text-gold">
            N
            <span className="absolute right-1 top-1 h-1 w-1 rounded-full bg-gold" />
          </span>
          {!isCollapsed && (
            <span className="flex min-w-0 flex-col text-left">
              <span className="truncate text-small font-semibold uppercase tracking-[0.24em] text-text">
                NEXUM
              </span>
              <span className="truncate text-nano uppercase tracking-[0.18em] text-text-faint">
                Project Intelligence
              </span>
            </span>
          )}
        </button>
      </div>

      <nav
        ref={withIndicator ? desktopNavRef : undefined}
        aria-label="Main navigation"
        className="relative flex flex-1 flex-col gap-0.5 overflow-y-auto overflow-x-visible p-3"
      >
        {withIndicator && indicatorTop !== null && (
          <span
            aria-hidden
            className="absolute left-0 h-6 w-[3px] -translate-y-1/2 rounded-full bg-gold transition-[top] duration-[var(--motion-spring)] ease-spring"
            style={{ top: indicatorTop }}
          />
        )}

        <p className={cn('eyebrow px-2 pb-1 pt-1', isCollapsed && 'sr-only')}>Workspace</p>
        {navItems.map((item) => renderLink(item.label, item.to, isCollapsed, item.to === '/'))}

        <div className="flex-1" />

        {!isCollapsed && (
          <div className="mx-1 mb-3 rounded-md border border-border bg-surface-2 p-3 text-small">
            <p className="font-medium text-text">A little context goes a long way.</p>
            <p className="mt-1 text-text-muted">Keep the knowledge. Move the project forward.</p>
            <button
              type="button"
              onClick={() => setAboutOpen(true)}
              className="mt-2 font-medium text-primary transition-colors duration-120 hover:text-primary-hover"
            >
              About NEXUM
            </button>
          </div>
        )}

        <div className="space-y-0.5">
          {secondaryNavItems.map((item) => renderLink(item.label, item.to, isCollapsed))}
          {isCollapsed ? (
            <Tooltip content="Help & Documentation" side="right" triggerClassName="w-full">
              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                aria-label="Help & Documentation"
                className="flex h-9 w-full items-center justify-center rounded-sm text-text-muted transition-colors duration-120 hover:bg-surface-2 hover:text-text"
              >
                <HelpCircle aria-hidden className="h-4 w-4 shrink-0 text-text-faint" />
              </button>
            </Tooltip>
          ) : (
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className="flex h-9 w-full items-center gap-3 rounded-sm px-3 text-sm font-medium text-text-muted transition-colors duration-120 hover:bg-surface-2 hover:text-text"
            >
              <HelpCircle aria-hidden className="h-4 w-4 shrink-0 text-text-faint" />
              <span>Help & Documentation</span>
            </button>
          )}
        </div>
      </nav>

      <div className="border-t border-border p-2">
        {showToggle &&
          (isCollapsed ? (
            <Tooltip content="Expand sidebar" side="right" triggerClassName="w-full">
              <button
                type="button"
                onClick={onToggleCollapsed}
                aria-label="Expand sidebar"
                aria-expanded={false}
                className="mb-1 flex h-9 w-full items-center justify-center rounded-sm text-text-muted transition-colors duration-120 hover:bg-surface-2 hover:text-text"
              >
                <PanelLeftOpen aria-hidden className="h-4 w-4" />
              </button>
            </Tooltip>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapsed}
              aria-label="Collapse sidebar"
              aria-expanded
              className="mb-1 flex h-9 w-full items-center gap-3 rounded-sm px-3 text-small font-medium text-text-muted transition-colors duration-120 hover:bg-surface-2 hover:text-text"
            >
              <PanelLeftClose aria-hidden className="h-4 w-4 shrink-0 text-text-faint" />
              <span>Collapse</span>
            </button>
          ))}
        <WorkspaceSwitcher collapsed={isCollapsed} />
      </div>
    </div>
  )

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-sidebar hidden flex-col border-r border-border bg-surface transition-[width] duration-280 ease-nexum lg:flex',
          collapsed ? 'w-[72px]' : 'w-[256px]',
        )}
      >
        {content(collapsed, true, true)}
      </aside>

      {/* Mobile overlay drawer (below 1024px) */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-drawer flex w-[256px] flex-col border-r border-border bg-surface shadow-e3 transition-transform duration-280 ease-nexum lg:hidden',
          mobileOpen ? 'translate-x-0' : 'pointer-events-none -translate-x-full',
        )}
        aria-hidden={!mobileOpen}
        inert={!mobileOpen}
      >
        {content(false, false, false)}
      </aside>

      <Modal
        open={aboutOpen}
        onClose={() => setAboutOpen(false)}
        title="About NEXUM"
        description="NEXUM is a Project Continuity Platform. Evidence states describe how well a claim is supported."
        size="sm"
        footer={
          <Button variant="secondary" size="sm" onClick={() => setAboutOpen(false)}>
            Close
          </Button>
        }
      >
        <StateLegend />
      </Modal>

      <Modal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="Help & Documentation"
        size="sm"
        footer={
          <Button variant="secondary" size="sm" onClick={() => setHelpOpen(false)}>
            Close
          </Button>
        }
      >
        <p className="text-sm text-text-muted">
          Press <span className="font-mono text-text">⌘K</span> or{' '}
          <span className="font-mono text-text">Ctrl K</span> to search pages, projects and
          records. Esc closes any panel.
        </p>
      </Modal>
    </>
  )
}
