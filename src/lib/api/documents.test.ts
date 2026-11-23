import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computeSourceHash } from '@/lib/outputs'
import type { GenerationInput } from '@/lib/outputs'

interface FakeResult {
  data: unknown
  error: { message: string; code: string } | null
  count?: number | null
}

interface FakeBuilder extends PromiseLike<FakeResult> {
  select: (...args: unknown[]) => FakeBuilder
  eq: (...args: unknown[]) => FakeBuilder
  is: (...args: unknown[]) => FakeBuilder
  in: (...args: unknown[]) => FakeBuilder
  order: (...args: unknown[]) => FakeBuilder
  limit: (...args: unknown[]) => FakeBuilder
  range: (...args: unknown[]) => Promise<FakeResult>
  maybeSingle: () => Promise<FakeResult>
  single: () => Promise<FakeResult>
  insert: (payload: Record<string, unknown>) => FakeBuilder
  update: (payload: Record<string, unknown>) => FakeBuilder
}

const fake = vi.hoisted(() => ({
  queues: new Map<string, FakeResult[]>(),
  singles: new Map<string, FakeResult>(),
  inserts: [] as Array<{ table: string; payload: Record<string, unknown> }>,
  updates: [] as Array<{ table: string; payload: Record<string, unknown> }>,
  rpcResult: { data: null, error: null } as FakeResult,
}))

function resetFake(): void {
  fake.queues.clear()
  fake.singles.clear()
  fake.inserts = []
  fake.updates = []
  fake.rpcResult = { data: null, error: null }
}

function defaultResult(): FakeResult {
  return { data: [], error: null }
}

function nextResult(table: string): FakeResult {
  const queue = fake.queues.get(table)

  if (queue && queue.length > 0) {
    return queue.shift() as FakeResult
  }

  return defaultResult()
}

function makeBuilder(table: string): FakeBuilder {
  let settled = false

  const settle = (): FakeResult => {
    settled = true
    return nextResult(table)
  }

  const builder: FakeBuilder = {
    select: () => builder,
    eq: () => builder,
    is: () => builder,
    in: () => builder,
    order: () => builder,
    limit: () => builder,
    range: () => Promise.resolve(settle()),
    maybeSingle: () => Promise.resolve(fake.singles.get(table) ?? { data: null, error: null }),
    single: () =>
      Promise.resolve(fake.singles.get(`${table}:single`) ?? { data: null, error: null }),
    insert: (payload) => {
      fake.inserts.push({ table, payload })
      return builder
    },
    update: (payload) => {
      fake.updates.push({ table, payload })
      return builder
    },
    then: (onFulfilled, onRejected) => {
      const result = settled ? defaultResult() : settle()
      return Promise.resolve(result).then(onFulfilled, onRejected)
    },
  }

  return builder
}

vi.mock('@/lib/supabase', () => ({
  requireSupabase: () => ({
    from: (table: string) => makeBuilder(table),
    rpc: () => Promise.resolve(fake.rpcResult),
  }),
}))

import {
  DocumentError,
  generateDocument,
  getStaleness,
  mapDocumentError,
  parseEvidence,
  saveDraftEdit,
} from '@/lib/api/documents'

function emptyInput(): GenerationInput {
  return {
    project: { id: 'project-1', name: 'Empty project' },
    generatedAt: '2026-05-01T09:00:00.000Z',
    records: [],
    relations: [],
    reviewedFindings: [],
    pendingCount: 0,
    pendingTitles: [],
    rejectedCount: 0,
    decisions: [],
  }
}

function documentRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'doc-1',
    project_id: 'project-1',
    kind: 'handover',
    title: 'Developer handover: Empty project',
    content: '# Developer handover',
    status: 'draft',
    created_at: '2026-05-01T09:00:00.000Z',
    version: 1,
    previous_version_id: null,
    source_hash: 'hash',
    stats: {},
    included_finding_ids: [],
    generated_at: '2026-05-01T09:00:00.000Z',
    edited: false,
    approved_by: null,
    approved_at: null,
    approval_note: null,
    updated_at: '2026-05-01T09:00:00.000Z',
    superseded: false,
    ...overrides,
  }
}

function primeEmptyProject(projectId = 'project-1'): void {
  fake.singles.set('projects', {
    data: {
      id: projectId,
      workspace_id: 'workspace-1',
      name: 'Empty project',
      description: null,
      created_at: '2026-01-01T00:00:00.000Z',
    },
    error: null,
  })
  fake.queues.set('records', [{ data: [], error: null }])
  fake.queues.set('v_reviewed_findings', [{ data: [], error: null }])
  fake.queues.set('findings', [{ data: [], error: null }])
}

beforeEach(() => {
  resetFake()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('parseEvidence', () => {
  it('reads the view jsonb shape in position order', () => {
    expect(
      parseEvidence([
        { ref_id: 'PR-008', stance: 'mentions', excerpt: 'Text', position: 1 },
        { ref_id: 'DOC-001', stance: 'contradicts', excerpt: null, position: 0 },
      ]),
    ).toEqual([
      { ref_id: 'DOC-001', stance: 'contradicts', label: null, excerpt: null, position: 0 },
      { ref_id: 'PR-008', stance: 'mentions', label: null, excerpt: 'Text', position: 1 },
    ])
  })

  it('drops malformed entries instead of inventing evidence', () => {
    expect(parseEvidence([{ ref_id: 4, stance: 'supports' }, null, 'x'])).toEqual([])
  })
})

describe('mapDocumentError', () => {
  it('maps an approval lock to the immutable message', () => {
    const error = mapDocumentError(
      new Error('invalid_document: Approved documents cannot be edited. Generate a new version instead.'),
    )

    expect(error.code).toBe('immutable')
    expect(error.message).toMatch(/approved and locked/i)
  })

  it('maps only drafts can be approved', () => {
    const error = mapDocumentError(new Error('invalid_document: Only drafts can be approved.'))

    expect(error.code).toBe('invalid_document')
    expect(error.message).toBe('Only drafts can be approved.')
  })

  it('maps a permission failure', () => {
    const error = mapDocumentError(
      new Error('invalid_document: You are not allowed to approve this document.'),
    )

    expect(error.code).toBe('not_allowed')
  })
})

describe('generateDocument', () => {
  it('inserts a new draft with the next version and provenance', async () => {
    primeEmptyProject()
    fake.singles.set('documents', { data: { id: 'doc-2', version: 2 }, error: null })
    fake.singles.set('documents:single', {
      data: documentRow({ id: 'doc-3', version: 3, previous_version_id: 'doc-2' }),
      error: null,
    })

    const document = await generateDocument('project-1', 'handover')

    expect(document.version).toBe(3)
    expect(fake.inserts).toHaveLength(1)

    const payload = fake.inserts[0].payload
    expect(payload).toMatchObject({
      project_id: 'project-1',
      kind: 'handover',
      status: 'draft',
      version: 3,
      previous_version_id: 'doc-2',
      edited: false,
      source_hash: computeSourceHash(emptyInput()),
      included_finding_ids: [],
    })
    expect(payload.stats).toMatchObject({
      recordsUsed: 0,
      findingsUsed: 0,
      accepted: 0,
      corrected: 0,
      pendingExcluded: 0,
    })
  })
})

describe('getStaleness', () => {
  it('marks a document out of date when the generation input changed', async () => {
    primeEmptyProject()
    fake.singles.set('documents', {
      data: documentRow({ source_hash: 'hash-from-an-older-run' }),
      error: null,
    })

    const staleness = await getStaleness('project-1', 'handover')

    expect(staleness.stale).toBe(true)
    expect(staleness.currentHash).toBe(computeSourceHash(emptyInput()))
  })

  it('reports fresh when the stored hash matches today’s input', async () => {
    primeEmptyProject()
    fake.singles.set('documents', {
      data: documentRow({ source_hash: computeSourceHash(emptyInput()) }),
      error: null,
    })

    expect((await getStaleness('project-1', 'handover')).stale).toBe(false)
  })

  it('reports no document when nothing was generated', async () => {
    fake.singles.set('documents', { data: null, error: null })

    const staleness = await getStaleness('project-1', 'handover')

    expect(staleness).toEqual({ document: null, currentHash: null, stale: false })
  })
})

describe('saveDraftEdit', () => {
  it('refuses to edit an approved document before updating', async () => {
    fake.singles.set('documents', { data: { id: 'doc-1', status: 'accepted' }, error: null })

    await expect(saveDraftEdit('doc-1', 'New content')).rejects.toMatchObject({
      code: 'immutable',
    })
    expect(fake.updates).toHaveLength(0)
  })

  it('marks a draft as edited', async () => {
    fake.singles.set('documents', { data: { id: 'doc-1', status: 'draft' }, error: null })
    fake.singles.set('documents:single', { data: documentRow({ edited: true }), error: null })

    const document = await saveDraftEdit('doc-1', 'New content')

    expect(document.edited).toBe(true)
    expect(fake.updates[0].payload).toEqual({ content: 'New content', edited: true })
  })

  it('rejects empty content', async () => {
    await expect(saveDraftEdit('doc-1', '   ')).rejects.toBeInstanceOf(DocumentError)
  })
})
