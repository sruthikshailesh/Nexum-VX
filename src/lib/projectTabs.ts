export type ProjectTabKey = 'overview' | 'records' | 'findings' | 'claims' | 'outputs' | 'map'

export const PROJECT_TABS: { key: ProjectTabKey; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'records', label: 'Records' },
  { key: 'map', label: 'Map' },
  { key: 'findings', label: 'Findings' },
  { key: 'claims', label: 'Claims' },
  { key: 'outputs', label: 'Outputs' },
]

export function projectTabPath(projectId: string, tab: ProjectTabKey): string {
  return tab === 'overview' ? `/projects/${projectId}` : `/projects/${projectId}/${tab}`
}

/** Reads the active tab from the URL so refresh and deep links work. */
export function resolveProjectTab(pathname: string, projectId: string): ProjectTabKey {
  const base = `/projects/${projectId}`
  if (!pathname.startsWith(base)) {
    return 'overview'
  }

  const segment = pathname.slice(base.length).replace(/^\//, '').split('/')[0]
  return segment === 'records' || segment === 'map' || segment === 'findings' || segment === 'claims' || segment === 'outputs'
    ? (segment as ProjectTabKey)
    : 'overview'
}
