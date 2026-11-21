import {
  FileOutput,
  FolderKanban,
  LayoutDashboard,
  MessageSquare,
  SearchCheck,
  Settings,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  label: string
  to: string
  icon: LucideIcon
}

export const navItems: NavItem[] = [
  { label: 'Dashboard', to: '/', icon: LayoutDashboard },
  { label: 'Projects', to: '/projects', icon: FolderKanban },
  { label: 'Findings', to: '/findings', icon: SearchCheck },
  { label: 'Ask', to: '/ask', icon: MessageSquare },
  { label: 'Outputs', to: '/outputs', icon: FileOutput },
  { label: 'Settings', to: '/settings', icon: Settings },
]

export function getPageTitle(pathname: string): string {
  const match = navItems.find((item) => item.to === pathname)

  if (match) {
    return match.label
  }

  if (pathname.startsWith('/projects/')) {
    return 'Project'
  }

  return 'NEXUM'
}
