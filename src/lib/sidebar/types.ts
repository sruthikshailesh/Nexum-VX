export type SidebarPinKind = 'project' | 'finding' | 'decision' | 'document' | 'record'

export type SidebarRecentKind = SidebarPinKind

export interface SidebarPin {
  kind: SidebarPinKind
  id: string
  projectId: string | null
  label: string
  ts: number
}

export interface SidebarRecent {
  kind: SidebarRecentKind
  id: string
  projectId: string | null
  label: string
  ts: number
  /** Optional route; when absent the sidebar derives one from kind/id/projectId. */
  to?: string
}

export interface SidebarScope {
  userId: string | null
  workspaceId: string | null
}

export type SidebarSection = 'pinned' | 'projects' | 'recents'

export const SIDEBAR_SECTIONS: readonly SidebarSection[] = [
  'pinned',
  'projects',
  'recents',
] as const

export const PIN_CAP = 20
export const RECENT_CAP = 12
