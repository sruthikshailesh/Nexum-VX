import { describe, expect, it } from 'vitest'
import { mapProjectSummary, type ProjectSummaryInput } from '@/lib/api/projects'

const EMPTY: ProjectSummaryInput = {
  records: [],
  recordTotal: null,
  findings: [],
  sources: [],
  documentCount: 0,
  latestRun: null,
}

describe('mapProjectSummary', () => {
  it('maps an empty project to zeroed data', () => {
    expect(mapProjectSummary(EMPTY)).toEqual({
      recordTotal: 0,
      linkTotal: 0,
      typeCounts: { document: 0, meeting: 0, issue: 0, task: 0, pr: 0, commit: 0 },
      sourceCount: 0,
      findings: { verified: 0, partial: 0, conflicting: 0, unknown: 0 },
      documentCount: 0,
      documents: { total: 0, handovers: 0, featureDocs: 0, agentContexts: 0, approved: 0 },
      latestRun: null,
      activity: [],
      lastRecordChange: null,
      reviews: null,
      decisions: null,
    })
  })

  it('counts record types, sources, documents and open findings', () => {
    const summary = mapProjectSummary({
      ...EMPTY,
      recordTotal: 3,
      records: [
        {
          ref_id: 'DOC-1',
          type: 'document',
          title: 'Architecture',
          created_at: '2026-01-01T10:00:00.000Z',
          updated_at: '2026-01-02T10:00:00.000Z',
        },
        {
          ref_id: 'ISS-2',
          type: 'issue',
          title: 'Retry storm',
          created_at: '2026-01-02T10:00:00.000Z',
          updated_at: null,
        },
        {
          ref_id: 'PR-3',
          type: 'pr',
          title: 'Merge retries',
          created_at: '2026-01-03T10:00:00.000Z',
          updated_at: '2026-01-03T11:00:00.000Z',
        },
      ],
      sources: [
        {
          id: 'source-1',
          name: 'demo-seed',
          file_name: 'demo-seed',
          created_at: '2026-01-01T09:00:00.000Z',
        },
      ],
      documentCount: 2,
      documents: [
        {
          id: 'doc-1',
          kind: 'handover',
          title: 'Developer handover: Demo',
          status: 'draft',
          version: 1,
          generated_at: '2026-01-08T10:00:00.000Z',
          approved_at: null,
          created_at: '2026-01-08T10:00:00.000Z',
        },
        {
          id: 'doc-2',
          kind: 'handover',
          title: 'Developer handover: Demo',
          status: 'accepted',
          version: 2,
          generated_at: '2026-01-09T10:00:00.000Z',
          approved_at: '2026-01-09T11:00:00.000Z',
          created_at: '2026-01-09T10:00:00.000Z',
        },
      ],
      findings: [
        {
          id: 'finding-1',
          title: 'Old retry doc',
          state: 'conflicting',
          review_status: 'pending',
          created_at: '2026-01-04T10:00:00.000Z',
          updated_at: '2026-01-04T10:00:00.000Z',
          resolved_at: null,
        },
        {
          id: 'finding-2',
          title: 'Resolved finding',
          state: 'unknown',
          review_status: 'pending',
          created_at: '2026-01-05T10:00:00.000Z',
          updated_at: '2026-01-05T10:00:00.000Z',
          resolved_at: '2026-01-06T10:00:00.000Z',
        },
        {
          id: 'finding-3',
          title: 'Accepted finding',
          state: 'verified',
          review_status: 'accepted',
          created_at: '2026-01-05T11:00:00.000Z',
          updated_at: '2026-01-07T11:00:00.000Z',
          resolved_at: null,
        },
      ],
    })

    expect(summary.recordTotal).toBe(3)
    expect(summary.typeCounts).toEqual({
      document: 1,
      meeting: 0,
      issue: 1,
      task: 0,
      pr: 1,
      commit: 0,
    })
    expect(summary.sourceCount).toBe(1)
    expect(summary.documentCount).toBe(2)
    expect(summary.documents).toEqual({
      total: 2,
      handovers: 2,
      featureDocs: 0,
      agentContexts: 0,
      approved: 1,
    })
    // Resolved findings are excluded from the state counts.
    expect(summary.findings).toEqual({
      verified: 1,
      partial: 0,
      conflicting: 1,
      unknown: 0,
    })
    // Latest record change wins, including updated_at when present.
    expect(summary.lastRecordChange).toBe('2026-01-03T11:00:00.000Z')

    const reviewEvent = summary.activity.find((item) => item.kind === 'review')
    expect(reviewEvent).toMatchObject({ id: 'review:finding-3', detail: 'Accepted' })
    expect(summary.reviews).toBeNull()

    expect(summary.activity.find((item) => item.id === 'document-generated:doc-2')).toMatchObject({
      kind: 'document',
      detail: 'Generated',
    })
    expect(summary.activity.find((item) => item.id === 'document-approved:doc-2')).toMatchObject({
      kind: 'document',
      detail: 'Approved',
    })
  })

  it('orders activity newest first and caps it at eight items', () => {
    const summary = mapProjectSummary({
      ...EMPTY,
      records: Array.from({ length: 10 }).map((_, index) => ({
        ref_id: `DOC-${index}`,
        type: 'document' as const,
        title: `Record ${index}`,
        created_at: `2026-01-${String(index + 1).padStart(2, '0')}T10:00:00.000Z`,
        updated_at: null,
      })),
      sources: [
        {
          id: 'source-1',
          name: 'demo-seed',
          file_name: null,
          created_at: '2026-02-01T10:00:00.000Z',
        },
      ],
    })

    expect(summary.activity).toHaveLength(8)
    expect(summary.activity[0]).toMatchObject({ kind: 'source', title: 'demo-seed' })
    expect(summary.activity[1]).toMatchObject({ kind: 'record', title: 'Record 9' })

    const times = summary.activity.map((item) => item.at)
    expect([...times].sort((a, b) => b.localeCompare(a))).toEqual(times)
  })

  it('maps the latest analysis run', () => {
    const summary = mapProjectSummary({
      ...EMPTY,
      latestRun: {
        id: 'run-1',
        status: 'succeeded',
        rules_version: '1.2.0',
        started_at: '2026-01-01T10:00:00.000Z',
        finished_at: '2026-01-01T10:00:05.000Z',
        record_count: 11,
      },
    })

    expect(summary.latestRun).toEqual({
      id: 'run-1',
      status: 'succeeded',
      rulesVersion: '1.2.0',
      startedAt: '2026-01-01T10:00:00.000Z',
      finishedAt: '2026-01-01T10:00:05.000Z',
      recordCount: 11,
    })
  })
})
