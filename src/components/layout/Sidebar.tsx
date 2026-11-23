import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  FileOutput,
  FolderKanban,
  HelpCircle,
  LayoutDashboard,
  MessageSquare,
  Scale,
  SearchCheck,
  Settings,
  type LucideIcon,
} from 'lucide-react'
import { navItems, secondaryNavItems } from '@/lib/navigation'
import { StateLegend } from '@/components/nexum/StateLegend'
import { WorkspaceSwitcher } from '@/components/layout/WorkspaceSwitcher'
import { cn } from '@/lib/utils'

// Map nav item to icon (fallback)
const iconMap: Record<string, LucideIcon> = {
  Overview: LayoutDashboard,
  Projects: FolderKanban,
  'Knowledge Base': BookOpen,
  Decisions: Scale,
  'Evidence & Conflicts': SearchCheck,
  'Handover Reports': FileOutput,
  'Ask the Project': MessageSquare,
  Settings: Settings,
}

interface SidebarProps {
  collapsed: boolean
  onToggleCollapsed: () => void
  mobileOpen: boolean
  onCloseMobile: () => void
}

export function Sidebar({ collapsed, onToggleCollapsed, mobileOpen, onCloseMobile }: SidebarProps) {
  const navigate = useNavigate()
  const [aboutOpen, setAboutOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)

  const widthClass = collapsed ? 'w-[72px]' : 'w-[256px]'

  const sidebarContent = (
    <div className="flex h-full flex-col">
      {/* Logo */}
      <div className="flex h-16 items-center border-b border-border px-4">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="flex min-w-0 items-center gap-2.5"
          aria-label="NEXUM home"
        >
          <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-accent bg-surface-2 font-mono text-sm font-medium text-accent">
            N
            <span className="absolute right-1 top-1 h-1 w-1 rounded-full bg-accent" />
          </span>
          {!collapsed && (
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-xs font-semibold uppercase tracking-[0.32em] text-text">
                NEXUM
              </span>
              <span className="truncate text-[9px] uppercase tracking-[0.18em] text-muted">
                Project Intelligence
              </span>
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={onToggleCollapsed}
          className="ml-auto hidden rounded-lg p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-text lg:inline-flex"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4 rotate-90" />}
        </button>
      </div>

      {/* Nav */}
      <nav aria-label="Main navigation" className="flex flex-1 flex-col gap-1 overflow-y-auto p-3">
        <p className={cn('px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-muted', collapsed && 'sr-only')}>
          Workspace
        </p>
        {navItems.map((item) => {
          const Icon = iconMap[item.label] ?? LayoutDashboard
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={onCloseMobile}
              title={collapsed ? item.label : undefined}
              aria-label={item.label}
              className={({ isActive }) =>
                cn(
                  'relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  collapsed ? 'justify-center' : 'justify-start',
                  isActive
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted hover:bg-surface-2 hover:text-text',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span
                      aria-hidden
                      className="absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-full bg-accent"
                    />
                  )}
                  <Icon aria-hidden className="h-4 w-4 shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                  {!collapsed && item.badge ? (
                    <span className="ml-auto rounded-full bg-accent/20 px-2 py-0.5 text-[10px] font-semibold text-accent">
                      {item.badge}
                    </span>
                  ) : null}
                </>
              )}
            </NavLink>
          )
        })}

        <div className="flex-1" />

        {/* Context card */}
        {!collapsed && (
          <div className="mx-1 mb-3 rounded-xl border border-border bg-surface-2 p-3 text-xs">
            <p className="font-medium text-text">A little context goes a long way.</p>
            <p className="mt-1 text-muted">Keep the knowledge. Move the project forward.</p>
            <button
              type="button"
              onClick={() => setAboutOpen(true)}
              className="mt-2 font-medium text-primary transition-colors hover:text-primary-hover"
            >
              About NEXUM
            </button>
          </div>
        )}

        {/* Settings & Help */}
        <div className="space-y-1">
          {secondaryNavItems.map((item) => {
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onCloseMobile}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  cn(
                    'relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    collapsed ? 'justify-center' : 'justify-start',
                    isActive ? 'bg-primary/10 text-primary' : 'text-muted hover:bg-surface-2 hover:text-text',
                  )
                }
              >
                <Settings aria-hidden className="h-4 w-4 shrink-0" />
                {!collapsed && <span>{item.label}</span>}
              </NavLink>
            )
          })}
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            title={collapsed ? 'Help & Documentation' : undefined}
            className={cn(
              'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted transition-colors hover:bg-surface-2 hover:text-text',
              collapsed && 'justify-center',
            )}
          >
            <HelpCircle aria-hidden className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Help & Documentation</span>}
          </button>
        </div>
      </nav>

      {/* Workspace switcher at bottom-left */}
      <div className="border-t border-border p-2">
        <WorkspaceSwitcher collapsed={collapsed} />
      </div>
    </div>
  )

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-border bg-surface transition-[width] duration-200 lg:flex',
          widthClass,
        )}
      >
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-[256px] flex-col border-r border-border bg-surface transition-transform duration-200 lg:hidden',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        {sidebarContent}
      </aside>

      {/* About modal */}
      {aboutOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button type="button" aria-label="Close" onClick={() => setAboutOpen(false)} className="absolute inset-0 bg-scrim" />
          <div role="dialog" aria-modal="true" className="relative w-full max-w-md rounded-xl border border-border bg-surface p-5">
            <h2 className="text-base font-semibold text-text">About NEXUM</h2>
            <p className="mt-2 text-sm text-muted">
              NEXUM is an AI-powered Project Continuity Platform. Evidence states describe how well a
              claim is supported.
            </p>
            <div className="mt-4">
              <StateLegend />
            </div>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setAboutOpen(false)}
                className="rounded-lg border border-border bg-surface-2 px-3 py-1.5 text-sm text-text"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Help modal */}
      {helpOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button type="button" aria-label="Close" onClick={() => setHelpOpen(false)} className="absolute inset-0 bg-scrim" />
          <div role="dialog" aria-modal="true" className="relative w-full max-w-md rounded-xl border border-border bg-surface p-5">
            <h2 className="text-base font-semibold text-text">Help & Documentation</h2>
            <p className="mt-2 text-sm text-muted">Keyboard shortcuts: ⌘K / Ctrl+K opens the command palette.</p>
            <p className="mt-2 text-sm text-muted">Documentation link placeholder.</p>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                className="rounded-lg border border-border bg-surface-2 px-3 py-1.5 text-sm text-text"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
