import type { OverviewDocument, ProjectFacts } from '@/lib/overview/types'

export type InboxItemKind =
  | 'failed_run'
  | 'pending_review'
  | 'stale_analysis'
  | 'needs_rereview'
  | 'stale_output'
  | 'decision_candidates'
  | 'open_decisions'

export interface InboxItem {
  /** Stable across count changes: one row per project and kind. */
  key: string
  kind: InboxItemKind
  projectId: string
  projectName: string
  sentence: string
  to: string
  count: number
  /** Changes whenever the underlying count or source hash changes. */
  fingerprint: string
  at: string | null
}

export const INBOX_PROJECT_CAP = 10

const KIND_ORDER: Record<InboxItemKind, number> = {
  failed_run: 0,
  pending_review: 1,
  stale_analysis: 2,
  needs_rereview: 3,
  stale_output: 4,
  decision_candidates: 5,
  open_decisions: 6,
}

function plural(count: number, one: string, many: string): string {
  return count === 1 ? `1 ${one}` : `${count} ${many}`
}

function findingsPath(projectId: string): string {
  return `/projects/${projectId}/findings`
}

/**
 * Outputs the Outputs tab would also mark out of date. The fact loader already
 * computed this from the source hash; an unknown hash is never counted.
 */
export function staleDocuments(project: ProjectFacts): OverviewDocument[] {
  return project.documents.filter((document) => document.stale === true)
}

/**
 * One inbox item per project and kind, derived only from loaded facts.
 * Projects are capped to the most recently active ones.
 */
export function deriveInbox(
  projects: ProjectFacts[],
  cap: number = INBOX_PROJECT_CAP,
): InboxItem[] {
  const capped = [...projects]
    .sort((a, b) => b.activityAt.localeCompare(a.activityAt) || a.name.localeCompare(b.name))
    .slice(0, Math.max(0, Math.floor(cap)))

  const items: InboxItem[] = []

  for (const project of capped) {
    const base = { projectId: project.id, projectName: project.name }
    const reviews = project.reviews
    const decisions = project.decisions

    if (project.latestRun?.status === 'failed') {
      items.push({
        ...base,
        key: `failed_run:${project.id}`,
        kind: 'failed_run',
        sentence: 'The last analysis run failed. Re-run it to refresh findings.',
        to: findingsPath(project.id),
        count: 1,
        fingerprint: `failed_run:${project.latestRun.id}:${project.latestRun.finishedAt ?? 'open'}`,
        at: project.latestRun.finishedAt,
      })
    }

    if (reviews && reviews.pending > 0) {
      const conflicting = project.findings.filter(
        (finding) =>
          !finding.resolvedAt &&
          finding.reviewStatus === 'pending' &&
          finding.state === 'conflicting',
      ).length
      const detail =
        conflicting > 0
          ? `, ${plural(conflicting, 'conflict', 'conflicts')}`
          : ''

      items.push({
        ...base,
        key: `pending_review:${project.id}`,
        kind: 'pending_review',
        sentence: `${plural(reviews.pending, 'finding is', 'findings are')} waiting for review${detail}.`,
        to: findingsPath(project.id),
        count: reviews.pending,
        fingerprint: `pending_review:${reviews.pending}:${conflicting}`,
        at: project.latestRecordChange,
      })
    }

    const staleAnalysis = Boolean(
      project.latestRun?.finishedAt &&
        project.latestRecordChange &&
        project.latestRecordChange > project.latestRun.finishedAt,
    )

    if (staleAnalysis) {
      items.push({
        ...base,
        key: `stale_analysis:${project.id}`,
        kind: 'stale_analysis',
        sentence: 'Records changed since the last analysis.',
        to: `/projects/${project.id}`,
        count: 1,
        fingerprint: `stale_analysis:${project.latestRecordChange}:${project.latestRun?.finishedAt ?? ''}`,
        at: project.latestRecordChange,
      })
    }

    if (reviews && reviews.needsRereview > 0) {
      items.push({
        ...base,
        key: `needs_rereview:${project.id}`,
        kind: 'needs_rereview',
        sentence: `${plural(reviews.needsRereview, 'finding needs', 'findings need')} re-review after new evidence.`,
        to: findingsPath(project.id),
        count: reviews.needsRereview,
        fingerprint: `needs_rereview:${reviews.needsRereview}:${project.latestRecordChange ?? ''}`,
        at: project.latestRecordChange,
      })
    }

    const stale = staleDocuments(project)

    if (stale.length > 0) {
      items.push({
        ...base,
        key: `stale_output:${project.id}`,
        kind: 'stale_output',
        sentence: `${plural(stale.length, 'output is', 'outputs are')} out of date.`,
        to: `/projects/${project.id}/outputs`,
        count: stale.length,
        fingerprint: `stale_output:${stale
          .map((document) => `${document.kind}:${document.sourceHash ?? ''}`)
          .sort()
          .join(',')}`,
        at: project.latestRecordChange,
      })
    }

    if (decisions && decisions.openCandidates > 0) {
      items.push({
        ...base,
        key: `decision_candidates:${project.id}`,
        kind: 'decision_candidates',
        sentence: `${plural(decisions.openCandidates, 'decision candidate is', 'decision candidates are')} waiting for review.`,
        to: '/decisions',
        count: decisions.openCandidates,
        fingerprint: `decision_candidates:${decisions.openCandidates}:${decisions.lastDetectedAt ?? ''}`,
        at: decisions.lastDetectedAt,
      })
    }

    if (decisions && decisions.openAccepted > 0) {
      items.push({
        ...base,
        key: `open_decisions:${project.id}`,
        kind: 'open_decisions',
        sentence: `${plural(decisions.openAccepted, 'open decision is', 'open decisions are')} still open.`,
        to: '/decisions',
        count: decisions.openAccepted,
        fingerprint: `open_decisions:${decisions.openAccepted}`,
        at: decisions.lastDetectedAt,
      })
    }
  }

  return items.sort((a, b) => {
    const byKind = KIND_ORDER[a.kind] - KIND_ORDER[b.kind]
    if (byKind !== 0) return byKind
    return b.projectName.localeCompare(a.projectName)
  })
}

export interface InboxGroup {
  projectId: string
  projectName: string
  items: InboxItem[]
}

/** Groups items by project, keeping the first-seen order. */
export function groupInbox(items: InboxItem[]): InboxGroup[] {
  const groups: InboxGroup[] = []
  const byProject = new Map<string, InboxGroup>()

  for (const item of items) {
    let group = byProject.get(item.projectId)

    if (!group) {
      group = { projectId: item.projectId, projectName: item.projectName, items: [] }
      byProject.set(item.projectId, group)
      groups.push(group)
    }

    group.items.push(item)
  }

  return groups
}
