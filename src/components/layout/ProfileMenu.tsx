import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BookOpen,
  ChevronDown,
  FileOutput,
  FolderKanban,
  GitBranch,
  Keyboard,
  LogOut,
  SearchCheck,
  Settings as SettingsIcon,
  User,
  Users,
} from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { useOverlayLayer } from '@/hooks/useOverlayLayer'
import { useToast } from '@/hooks/useToast'
import { useWorkspace } from '@/hooks/useWorkspace'
import { useProjects } from '@/hooks/useProjects'
import { getProfile } from '@/lib/api/workspaces'
import { listSources } from '@/lib/api/sources'
import { countPendingConflicting } from '@/lib/api/findings'
import { countDocuments } from '@/lib/api/documents'
import { countRecords } from '@/lib/api/records'
import { getApiErrorMessage } from '@/lib/api/client'
import { cn } from '@/lib/utils'

interface Counts {
  projects: number
  records: number
  sources: number
  repos: string[]
  conflicts: number
  reports: number
}

const EMPTY_COUNTS: Counts = { projects: 0, records: 0, sources: 0, repos: [], conflicts: 0, reports: 0 }

export function ProfileMenu() {
  const { user, signOut } = useAuth()
  const { toast } = useToast()
  const { workspace } = useWorkspace()
  const { projects } = useProjects()
  const navigate = useNavigate()

  const [open, setOpen] = useState(false)
  const [profile, setProfile] = useState<Awaited<ReturnType<typeof getProfile>>>(null)
  const [counts, setCounts] = useState<Counts>(EMPTY_COUNTS)
  const [reposOpen, setReposOpen] = useState(false)

  const containerRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const isTopLayer = useOverlayLayer(open)

  useEffect(() => {
    if (!open || !user) return
    let active = true
    void (async () => {
      try {
        const p = await getProfile(user.id)
        if (active) setProfile(p)
      } catch (profileError) {
        console.error('[profile menu] could not load profile', profileError)
        if (active) {
          toast({
            title: 'Could not load your profile',
            description: getApiErrorMessage(profileError),
            variant: 'error',
          })
        }
      }
    })()
    return () => {
      active = false
    }
  }, [open, user, toast])

  useEffect(() => {
    if (!open) return
    let active = true
    void (async () => {
      try {
        let records = 0
        let sources = 0
        const repos: string[] = []
        let conflicts = 0
        let reports = 0
        for (const project of projects) {
          records += await countRecords(project.id).catch(() => 0)
          const srcs = await listSources(project.id).catch(() => [])
          sources += srcs.length
          for (const s of srcs) {
            if (s.kind === 'github') repos.push(s.name)
          }
          conflicts += await countPendingConflicting(project.id).catch(() => 0)
          reports += await countDocuments(project.id).catch(() => 0)
        }
        if (active) {
          setCounts({ projects: projects.length, records, sources, repos, conflicts, reports })
        }
      } catch (countsError) {
        console.error('[profile menu] could not load work counts', countsError)
        if (active) {
          toast({
            title: 'Could not load your work counts',
            description: getApiErrorMessage(countsError),
            variant: 'error',
          })
        }
      }
    })()
    return () => {
      active = false
    }
  }, [open, projects, toast])

  useEffect(() => {
    if (!open) return
    const handler = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  useEffect(() => {
    if (!open) return
    const handler = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      // Only the topmost overlay reacts, and focus returns to the trigger.
      if (!isTopLayer()) return
      setOpen(false)
      triggerRef.current?.focus()
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [open, isTopLayer])

  const handleSignOut = async () => {
    const result = await signOut()
    if (result.error) {
      toast({ title: 'Could not sign out', description: result.error, variant: 'error' })
      return
    }
    toast({ title: 'Signed out' })
    navigate('/login', { replace: true })
  }

  const displayName = profile?.display_name ?? user?.email?.split('@')[0] ?? 'User'
  const handle = profile?.handle ?? ''
  const avatarUrl = profile?.avatar_url ?? null
  const initial = displayName.trim().charAt(0).toUpperCase()

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-1.5 rounded-full border border-border bg-surface-2 p-1 pr-2 transition-colors hover:bg-surface"
      >
        {avatarUrl ? (
          <img src={avatarUrl} alt="" className="h-7 w-7 rounded-full object-cover" />
        ) : (
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-fill text-xs font-semibold text-primary">
            {initial}
          </span>
        )}
        <ChevronDown className="h-3.5 w-3.5 text-muted" />
      </button>

      {open && (
        <div
          ref={menuRef}
          role="menu"
          className="absolute right-0 top-full z-dropdown mt-2 w-[280px] rounded-xl border border-border bg-surface-2 p-2 shadow-e2"
        >
          {/* Header */}
          <div className="flex items-start gap-3 px-2 py-2">
            {avatarUrl ? (
              <img src={avatarUrl} alt="" className="h-10 w-10 rounded-full object-cover" />
            ) : (
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-fill text-sm font-semibold text-primary">
                {initial}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-text">{displayName}</p>
              {handle && <p className="truncate text-xs text-muted">@{handle}</p>}
              <p className="truncate text-xs text-muted">{user?.email}</p>
              <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2 py-0.5 text-micro text-muted">
                <span className="truncate">{workspace?.name ?? 'Workspace'}</span>
                <span className="text-muted">· Owner</span>
              </div>
            </div>
          </div>

          <div className="my-1 border-t border-border" />

          {/* Section 1: account */}
          <div className="space-y-0.5">
            <MenuItem icon={User} label="Your profile" onClick={() => { navigate('/profile'); setOpen(false) }} />
            <MenuItem icon={Users} label="Your workspaces" onClick={() => { /* open switcher via event? */ setOpen(false) }} />
            <MenuItem icon={SettingsIcon} label="Settings" onClick={() => { navigate('/settings'); setOpen(false) }} />
          </div>

          <div className="my-1 border-t border-border" />

          {/* Section 2: your work */}
          <div className="space-y-0.5">
            <MenuItem icon={FolderKanban} label="Your projects" badge={counts.projects} onClick={() => { navigate('/projects'); setOpen(false) }} />
            <MenuItem icon={BookOpen} label="Your records" badge={counts.records} onClick={() => { navigate('/knowledge'); setOpen(false) }} />
            <MenuItem icon={BookOpen} label="Your sources" badge={counts.sources} onClick={() => { navigate('/knowledge'); setOpen(false) }} />
            {/* Repositories */}
            <div>
              <button
                type="button"
                onClick={() => setReposOpen((v) => !v)}
                className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-sm text-muted transition-colors hover:bg-surface hover:text-text"
              >
                <GitBranch className="h-4 w-4 shrink-0" />
                <span className="flex-1">Your repositories</span>
                <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', reposOpen && 'rotate-180')} />
              </button>
              {reposOpen && (
                <div className="ml-6 space-y-0.5 pb-1">
                  {counts.repos.length === 0 ? (
                    <>
                      <p className="px-2 py-1 text-xs text-muted">No repositories connected</p>
                      <button
                        type="button"
                        onClick={() => { navigate('/settings#integrations'); setOpen(false) }}
                        className="block w-full rounded-lg px-2 py-1 text-left text-xs text-primary hover:bg-surface"
                      >
                        Connect a repository
                      </button>
                    </>
                  ) : (
                    counts.repos.slice(0, 5).map((name) => (
                      <p key={name} className="truncate px-2 py-1 text-xs text-text">{name}</p>
                    ))
                  )}
                </div>
              )}
            </div>
            <MenuItem icon={SearchCheck} label="Evidence & Conflicts" badge={counts.conflicts} badgeGold onClick={() => { navigate('/findings'); setOpen(false) }} />
            <MenuItem icon={FileOutput} label="Handover reports" badge={counts.reports} onClick={() => { navigate('/outputs'); setOpen(false) }} />
          </div>

          <div className="my-1 border-t border-border" />

          {/* Section 3 */}
          <div className="space-y-0.5">
            <MenuItem icon={Keyboard} label="Keyboard shortcuts" onClick={() => setOpen(false)} />
            <MenuItem icon={BookOpen} label="Help & Documentation" onClick={() => setOpen(false)} />
          </div>

          <div className="my-1 border-t border-border" />

          {/* Footer */}
          <button
            type="button"
            onClick={handleSignOut}
            className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-sm text-evidence-conflicting transition-colors hover:bg-surface"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            Sign out
          </button>
        </div>
      )}
    </div>
  )
}

interface MenuItemProps {
  icon: React.ComponentType<{ className?: string }>
  label: string
  badge?: number
  badgeGold?: boolean
  onClick: () => void
}

function MenuItem({ icon: Icon, label, badge, badgeGold, onClick }: MenuItemProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-sm text-muted transition-colors hover:bg-surface hover:text-text"
    >
      <Icon className="h-4 w-4 shrink-0" />
      <span className="flex-1">{label}</span>
      {badge !== undefined && badge > 0 && (
        <span
          className={cn(
            'rounded-full px-2 py-0.5 text-micro font-semibold',
            badgeGold ? 'bg-gold-soft text-gold' : 'bg-surface text-text-faint',
          )}
        >
          {badge}
        </span>
      )}
    </button>
  )
}
