import {
  BookOpen,
  FileOutput,
  FolderKanban,
  LayoutDashboard,
  MessageSquare,
  Scale,
  SearchCheck,
  Settings,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  label: string
  to: string
  icon: LucideIcon
  /** Optional badge count (e.g. pending conflicting findings). */
  badge?: number
}

export const navItems: NavItem[] = [
  { label: 'Overview', to: '/', icon: LayoutDashboard },
  { label: 'Projects', to: '/projects', icon: FolderKanban },
  { label: 'Knowledge Base', to: '/knowledge', icon: BookOpen },
  { label: 'Decisions', to: '/decisions', icon: Scale },
  { label: 'Evidence & Conflicts', to: '/findings', icon: SearchCheck },
  { label: 'Handover Reports', to: '/outputs', icon: FileOutput },
  { label: 'Ask the Project', to: '/ask', icon: MessageSquare },
]

export const secondaryNavItems: NavItem[] = [
  { label: 'Settings', to: '/settings', icon: Settings },
]

export function getPageTitle(pathname: string): string {
  const match = [...navItems, ...secondaryNavItems].find((item) => item.to === pathname)

  if (match) {
    return match.label
  }

  if (pathname.startsWith('/projects/')) {
    return 'Project'
  }

  if (pathname === '/profile') {
    return 'Profile'
  }

  return 'NEXUM'
}
