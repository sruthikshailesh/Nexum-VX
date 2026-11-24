import { describe, expect, it } from 'vitest'
import { deriveInbox, groupInbox, INBOX_PROJECT_CAP } from '@/lib/inbox/derive'
import type { ProjectFacts } from '@/lib/overview/types'

function facts(partial: Partial<ProjectFacts> = {}): ProjectFacts {
  return {
    id: partial.id ?? 'p1',
    name: partial.name ?? 'ShopSphere',
    activityAt: partial.activityAt ?? '2026-11-20T00:00:00.000Z',
    records: [],
    findings: [],
    documents: [],
    latestRecordChange: null,
    latestRun: null,
    reviews: null,
    decisions: null,
    ...partial,
  }
}

const counts = {
  pending: 3,
  accepted: 0,
  corrected: 0,
  rejected: 0,
  needsRereview: 2,
  total: 5,
}

const decisions = {
  candidates: 4,
  accepted: 2,
  openAccepted: 1,
  openCandidates: 2,
  rejected: 0,
  superseded: 0,
  codeRecorded: 0,
  lastDetectedAt: '2026-11-18T00:00:00.000Z',
}

describe('deriveInbox', () => {
  it('derives every item kind from loaded facts', () => {
    const items = deriveInbox([
      facts({
        latestRecordChange: '2026-11-21T00:00:00.000Z',
        latestRun: {
          id: 'run-1',
          status: 'failed',
          finishedAt: '2026-11-20T00:00:00.000Z',
          error: 'engine error',
        },
        reviews: counts,
        decisions,
        findings: [
          {
            id: 'f1',
            title: 'Conflict',
            state: 'conflicting',
            reviewStatus: 'pending',
            resolvedAt: null,
            createdAt: '2026-11-01T00:00:00.000Z',
            updatedAt: '2026-11-01T00:00:00.000Z',
          },
        ],
        documents: [
          {
            kind: 'handover',
            status: 'draft',
            version: 1,
            generatedAt: '2026-11-19T00:00:00.000Z',
            sourceHash: 'hash-old',
            stale: true,
          },
          {
            kind: 'feature_doc',
            status: 'draft',
            version: 1,
            generatedAt: '2026-11-22T00:00:00.000Z',
            sourceHash: 'hash-fresh',
            stale: false,
          },
        ],
      }),
    ])

    expect(items.map((item) => item.kind)).toEqual([
      'failed_run',
      'pending_review',
      'stale_analysis',
      'needs_rereview',
      'stale_output',
      'decision_candidates',
      'open_decisions',
    ])

    const pending = items.find((item) => item.kind === 'pending_review')
    expect(pending?.sentence).toContain('3 findings are waiting for review')
    expect(pending?.sentence).toContain('1 conflict')
    expect(items.find((item) => item.kind === 'stale_output')?.count).toBe(1)
  })

  it('returns nothing for no projects or empty facts', () => {
    expect(deriveInbox([])).toEqual([])
    expect(deriveInbox([facts()])).toEqual([])
  })

  it('caps at the most recently active projects', () => {
    const projects = Array.from({ length: INBOX_PROJECT_CAP + 3 }, (_, index) =>
      facts({
        id: `p${index}`,
        name: `Project ${index}`,
        activityAt: `2026-11-${String(index + 1).padStart(2, '0')}T00:00:00.000Z`,
        reviews: counts,
      }),
    )

    const items = deriveInbox(projects)
    const projectsSeen = new Set(items.map((item) => item.projectId))

    expect(projectsSeen.size).toBe(INBOX_PROJECT_CAP)
    expect(projectsSeen.has('p0')).toBe(false)
  })

  it('groups items by project in first-seen order', () => {
    const groups = groupInbox(
      deriveInbox([
        facts({ id: 'a', name: 'Alpha', reviews: counts }),
        facts({ id: 'b', name: 'Beta', decisions }),
      ]),
    )

    expect(groups).toHaveLength(2)
    expect(groups[0]).toMatchObject({ projectId: 'a', projectName: 'Alpha' })
    expect(groups[0].items).toHaveLength(2)
  })

  it('changes the fingerprint when the underlying count changes', () => {
    const before = deriveInbox([facts({ reviews: counts })])[0]
    const after = deriveInbox([facts({ reviews: { ...counts, pending: 4 } })])[0]

    expect(before.key).toBe(after.key)
    expect(before.fingerprint).not.toBe(after.fingerprint)
  })
})
