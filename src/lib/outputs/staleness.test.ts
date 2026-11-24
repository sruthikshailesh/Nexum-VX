import { describe, expect, it } from 'vitest'
import {
  computeSourceHash,
  isDocumentStale,
  staleByKindFromLatest,
  type GenerationInput,
  type OutputDecision,
  type OutputRecord,
  type ReviewedFinding,
} from '@/lib/outputs'
import { staleDocuments } from '@/lib/inbox/derive'
import type { OverviewDocument, ProjectFacts } from '@/lib/overview/types'
import type { DocKind } from '@/types/database'

/**
 * One definition of "out of date": the Outputs tab compares the stored
 * source_hash with computeSourceHash(input). The rail and Inbox consume the
 * same comparison from the fact loader. These tests hold all three together.
 */

const RECORD: OutputRecord = {
  id: 'r1',
  ref_id: 'DOC-001',
  type: 'document',
  title: 'System architecture',
  body: 'Product search runs on Elasticsearch.',
  status: 'published',
  owner: 'Asha',
  occurred_at: '2026-01-10T09:00:00.000Z',
  metadata: null,
}

const FINDING: ReviewedFinding = {
  id: 'f1',
  type: 'outdated_doc',
  title: 'Architecture still lists Elasticsearch',
  effective_state: 'conflicting',
  effective_summary: 'The document predates the search migration.',
  recommended_action: 'Update the architecture.',
  caveats: [],
  open_questions: [],
  evidence: [
    {
      ref_id: 'DOC-001',
      stance: 'supports',
      label: 'Document',
      excerpt: 'Elasticsearch is part of the architecture.',
      position: 0,
    },
  ],
  evidence_hash: 'eh-1',
  review_status: 'accepted',
  review_note: null,
}

const DECISION: OutputDecision = {
  id: 'd1',
  kind: 'decided',
  status: 'accepted',
  title: 'Move search to Postgres',
  summary: 'Decommission Elasticsearch.',
  rationale: 'Hosting cost.',
  decidedAt: '2026-03-04T09:00:00.000Z',
  owner: 'Asha',
  evidenceHash: 'dh-1',
  supersededByTitle: null,
  sources: [],
  implementation: [],
  relatedFindingTitles: [],
}

function input(overrides: Partial<GenerationInput> = {}): GenerationInput {
  return {
    project: { id: 'p1', name: 'ShopSphere' },
    generatedAt: '2026-11-24T09:00:00.000Z',
    records: [RECORD],
    relations: [],
    reviewedFindings: [FINDING],
    pendingCount: 0,
    pendingTitles: [],
    rejectedCount: 0,
    decisions: [DECISION],
    ...overrides,
  }
}

function overviewDocument(kind: DocKind, sourceHash: string | null, currentHash: string): OverviewDocument {
  return {
    kind,
    status: 'draft',
    version: 1,
    generatedAt: '2026-11-20T09:00:00.000Z',
    sourceHash,
    stale: isDocumentStale(sourceHash, currentHash),
  }
}

function facts(documents: OverviewDocument[]): ProjectFacts {
  return {
    id: 'p1',
    name: 'ShopSphere',
    activityAt: '2026-11-20T00:00:00.000Z',
    records: [],
    findings: [],
    documents,
    latestRecordChange: null,
    latestRun: null,
    reviews: null,
    decisions: null,
  }
}

function railOutOfDate(documents: OverviewDocument[], kind: DocKind): boolean {
  return documents.find((document) => document.kind === kind)?.stale === true
}

function inboxOutOfDate(documents: OverviewDocument[], kind: DocKind): boolean {
  return staleDocuments(facts(documents)).some((document) => document.kind === kind)
}

function outputsOutOfDate(
  currentInput: GenerationInput,
  documents: Array<{ kind: DocKind; source_hash: string | null }>,
  kind: DocKind,
): boolean {
  return staleByKindFromLatest(documents, computeSourceHash(currentInput))[kind] === true
}

describe('one definition of out of date', () => {
  it('shows nothing when there is no document anywhere', () => {
    const current = input()
    const stale = staleByKindFromLatest([], computeSourceHash(current))

    expect(stale).toEqual({ handover: null, feature_doc: null, agent_context: null })
    expect(staleDocuments(facts([]))).toEqual([])
  })

  it('treats a fresh draft as not stale everywhere', () => {
    const current = input()
    const hash = computeSourceHash(current)
    const documents = [overviewDocument('handover', hash, hash)]

    expect(isDocumentStale(hash, hash)).toBe(false)
    expect(railOutOfDate(documents, 'handover')).toBe(false)
    expect(inboxOutOfDate(documents, 'handover')).toBe(false)
    expect(outputsOutOfDate(current, [{ kind: 'handover', source_hash: hash }], 'handover')).toBe(false)
  })

  it('treats an approved document with the same hash as not stale', () => {
    const current = input()
    const hash = computeSourceHash(current)
    const documents = [{ ...overviewDocument('handover', hash, hash), status: 'accepted' as const }]

    expect(railOutOfDate(documents, 'handover')).toBe(false)
    expect(inboxOutOfDate(documents, 'handover')).toBe(false)
    expect(outputsOutOfDate(current, [{ kind: 'handover', source_hash: hash }], 'handover')).toBe(false)
  })

  it('agrees when a changed review makes the document stale', () => {
    const hash = computeSourceHash(input())
    const changed = input({ reviewedFindings: [{ ...FINDING, review_status: 'corrected' }] })
    const documents = [overviewDocument('handover', hash, computeSourceHash(changed))]

    expect(railOutOfDate(documents, 'handover')).toBe(true)
    expect(inboxOutOfDate(documents, 'handover')).toBe(true)
    expect(outputsOutOfDate(changed, [{ kind: 'handover', source_hash: hash }], 'handover')).toBe(true)
  })

  it('agrees when a changed decision makes the document stale', () => {
    const hash = computeSourceHash(input())
    const changed = input({
      decisions: [{ ...DECISION, title: 'Move search to Postgres full-text' }],
    })
    const documents = [overviewDocument('feature_doc', hash, computeSourceHash(changed))]

    expect(railOutOfDate(documents, 'feature_doc')).toBe(true)
    expect(inboxOutOfDate(documents, 'feature_doc')).toBe(true)
    expect(
      outputsOutOfDate(changed, [{ kind: 'feature_doc', source_hash: hash }], 'feature_doc'),
    ).toBe(true)
  })

  it('agrees when a changed record makes the document stale', () => {
    const hash = computeSourceHash(input())
    const changed = input({
      records: [{ ...RECORD, body: 'Product search now runs on Postgres full-text.' }],
    })
    const documents = [overviewDocument('agent_context', hash, computeSourceHash(changed))]

    expect(railOutOfDate(documents, 'agent_context')).toBe(true)
    expect(inboxOutOfDate(documents, 'agent_context')).toBe(true)
    expect(
      outputsOutOfDate(changed, [{ kind: 'agent_context', source_hash: hash }], 'agent_context'),
    ).toBe(true)
  })

  it('shows nothing when a hash cannot be computed', () => {
    const current = input()
    const documents = [overviewDocument('handover', null, computeSourceHash(current))]

    expect(isDocumentStale(null, computeSourceHash(current))).toBeNull()
    expect(isDocumentStale('stored', null)).toBeNull()
    expect(railOutOfDate(documents, 'handover')).toBe(false)
    expect(inboxOutOfDate(documents, 'handover')).toBe(false)
    expect(staleDocuments(facts(documents))).toEqual([])
    expect(
      staleByKindFromLatest([{ kind: 'handover', source_hash: null }], computeSourceHash(current))
        .handover,
    ).toBeNull()
  })

  it('keeps every kind in agreement across mixed states', () => {
    const hash = computeSourceHash(input())
    const changed = input({ records: [{ ...RECORD, title: 'Renamed architecture' }] })
    const currentHash = computeSourceHash(changed)
    const documents = [
      overviewDocument('handover', hash, currentHash),
      overviewDocument('feature_doc', currentHash, currentHash),
    ]

    for (const kind of ['handover', 'feature_doc', 'agent_context'] as DocKind[]) {
      expect(railOutOfDate(documents, kind)).toBe(
        outputsOutOfDate(
          changed,
          documents.map((document) => ({ kind: document.kind, source_hash: document.sourceHash })),
          kind,
        ),
      )
      expect(inboxOutOfDate(documents, kind)).toBe(railOutOfDate(documents, kind))
    }
  })
})
