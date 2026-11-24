/**
 * Tiny in-memory cache for project data.
 *
 * Keys are plain strings (`project-summary:<id>`, `project-records:<id>:...`).
 * Tabs read from the cache first, so switching tabs does not refetch identical
 * data. Mutations invalidate by prefix from the API layer.
 */
const store = new Map<string, unknown>()

export function readCache<T>(key: string): T | undefined {
  return store.has(key) ? (store.get(key) as T) : undefined
}

export function writeCache<T>(key: string, value: T): void {
  store.set(key, value)
}

export function dropCache(key: string): void {
  store.delete(key)
}

/** Removes every entry whose key starts with `prefix`; no prefix clears all. */
export function invalidateCache(prefix?: string): void {
  if (!prefix) {
    store.clear()
    return
  }

  for (const key of [...store.keys()]) {
    if (key.startsWith(prefix)) {
      store.delete(key)
    }
  }
}

/** Prefix shared by every cached project resource, used to invalidate them all. */
export const PROJECT_CACHE_PREFIX = 'project-'

export const cacheKeys = {
  summary: (projectId: string) => `project-summary:${projectId}`,
  findings: (projectId: string) => `project-findings:${projectId}`,
  findingStates: (projectId: string) => `project-finding-states:${projectId}`,
  sources: (projectId: string) => `project-sources:${projectId}`,
  documents: (projectId: string) => `project-documents:${projectId}`,
  records: (projectId: string, filters: string) => `project-records:${projectId}:${filters}`,
  refIds: (projectId: string) => `project-ref-ids:${projectId}`,
  mapPreview: (projectId: string) => `project-map-preview:${projectId}`,
  workspaceOverview: (projectIds: string[]) =>
    `project-workspace-overview:${[...projectIds].sort().join(',')}`,
}
