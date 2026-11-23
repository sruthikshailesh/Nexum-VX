import { describe, expect, it } from 'vitest'
import { buildEdges } from '@shared/engine/graph.ts'
import { runRules } from '@shared/engine/index.ts'
import { DEPLOYMENT_MARKERS } from '@shared/engine/config.ts'
import { SHOPSPHERE_SEED } from '@/data/shopsphereSeed'
import { toRecordInsert } from '@/lib/demo/mapSeed'
import { buildAgentContext, buildFeatureBriefs, buildDocument, buildHandover } from '@/lib/outputs'
import { computeSourceHash } from '@/lib/outputs/shared'
import type {
  GenerationInput,
  OutputRecord,
  OutputRelation,
  ReviewedFinding,
} from '@/lib/outputs/types'
import type { EvidenceState, FindingType } from '@/types/database'

const GENERATED_AT = '2026-05-01T09:00:00.000Z'

function demoRecords(): OutputRecord[] {
  return SHOPSPHERE_SEED.map((seed) => {
    const row = toRecordInsert(seed, 'project', 'source')

    return {
      ref_id: row.ref_id as string,
      type: row.type as OutputRecord['type'],
      title: row.title,
      body: row.body ?? null,
      status: row.status ?? null,
      owner: row.owner ?? null,
      occurred_at: row.occurred_at ?? null,
      metadata: row.metadata ?? null,
    }
  })
}

function demoRelations(records: OutputRecord[]): OutputRelation[] {
  const { edges } = buildEdges(
    records.map((record) => ({
      ref_id: record.ref_id,
      title: record.title,
      body: record.body,
      metadata:
        record.metadata && typeof record.metadata === 'object' && !Array.isArray(record.metadata)
          ? (record.metadata as Record<string, unknown>)
          : null,
    })),
  )

  return [...edges].sort().map((key) => {
    const [from, to] = key.split('|')
    return { from, to }
  })
}

function isEvidenceState(value: string): value is EvidenceState {
  return value === 'verified' || value === 'partial' || value === 'conflicting' || value === 'unknown'
}

function demoReviewedFindings(records: OutputRecord[]): ReviewedFinding[] {
  const result = runRules(
    records.map((record) => ({
      ref_id: record.ref_id,
      type: record.type,
      title: record.title,
      body: record.body,
      status: record.status,
      owner: record.owner,
      occurred_at: record.occurred_at,
      metadata:
        record.metadata && typeof record.metadata === 'object' && !Array.isArray(record.metadata)
          ? (record.metadata as Record<string, unknown>)
          : null,
    })),
  )

  return result.findings.map((finding, index) => {
    if (!isEvidenceState(finding.state)) {
      throw new Error(`Unexpected state ${finding.state}`)
    }

    return {
      id: `finding-${index + 1}`,
      type: finding.type as FindingType,
      title: finding.title,
      effective_state: finding.state,
      effective_summary: finding.summary,
      recommended_action: finding.recommended_action,
      caveats: finding.caveats,
      open_questions: finding.open_questions,
      evidence: finding.evidence.map((item) => ({
        ref_id: item.ref_id,
        stance: item.stance,
        label: item.label,
        excerpt: item.excerpt,
        position: item.position,
      })),
      evidence_hash: finding.evidence_hash,
      review_status: 'accepted' as const,
      review_note: null,
    }
  })
}

export function demoInput(overrides: Partial<GenerationInput> = {}): GenerationInput {
  const records = demoRecords()

  return {
    project: { id: 'project-1', name: 'ShopSphere (Demo)' },
    generatedAt: GENERATED_AT,
    records,
    relations: demoRelations(records),
    reviewedFindings: demoReviewedFindings(records),
    pendingCount: 0,
    pendingTitles: [],
    rejectedCount: 0,
    decisions: [],
    ...overrides,
  }
}

function section(markdown: string, title: string): string {
  const start = markdown.indexOf(`## ${title}`)
  if (start < 0) return ''
  const rest = markdown.slice(start + title.length + 3)
  const next = rest.indexOf('\n## ')
  return next < 0 ? rest : rest.slice(0, next)
}

const REF = /\b(ARCH|DOC|MEETING|ISSUE|TASK|PR|COMMIT)[-_]\d+\b/

describe('output generators', () => {
  it('produces the same bytes for the same input', () => {
    const input = demoInput()

    expect(buildHandover(input).markdown).toBe(buildHandover(demoInput()).markdown)
    expect(buildFeatureBriefs(input).markdown).toBe(buildFeatureBriefs(demoInput()).markdown)
    expect(buildAgentContext(input).markdown).toBe(buildAgentContext(demoInput()).markdown)
    expect(buildDocument('handover', input).sourceHash).toBe(computeSourceHash(input))
  })

  it('matches the reviewed golden documents', () => {
    const input = demoInput()

    expect(buildHandover(input).markdown).toMatchSnapshot('handover')
    expect(buildFeatureBriefs(input).markdown).toMatchSnapshot('feature-briefs')
    expect(buildAgentContext(input).markdown).toMatchSnapshot('agent-context')
  })

  it('uses the six demo findings and their stats', () => {
    const document = buildHandover(demoInput())

    expect(document.stats).toEqual({
      recordsUsed: 11,
      findingsUsed: 6,
      accepted: 6,
      corrected: 0,
      pendingExcluded: 0,
    })
    expect(document.includedFindingIds).toHaveLength(6)
  })

  it('never uses pending or rejected findings as facts', () => {
    const input = demoInput({
      pendingCount: 2,
      pendingTitles: ['A pending secret title', 'Another pending title'],
      rejectedCount: 3,
    })

    for (const document of [
      buildHandover(input),
      buildFeatureBriefs(input),
      buildAgentContext(input),
    ]) {
      expect(document.markdown).not.toContain('pending secret')
      expect(document.markdown).not.toContain('Another pending title')
      expect(document.markdown.toLowerCase()).not.toContain('pending')
      expect(document.markdown.toLowerCase()).not.toContain('rejected')
      expect(document.stats.pendingExcluded).toBe(2)
    }
  })

  it('lets a human correction win over the engine state and wording', () => {
    const base = demoInput()
    const target = base.reviewedFindings.find((finding) =>
      finding.title.includes('payment,validation'),
    )

    expect(target).toBeDefined()

    const input = demoInput({
      reviewedFindings: base.reviewedFindings.map((finding) =>
        finding.id === target?.id
          ? {
              ...finding,
              effective_state: 'partial' as const,
              effective_summary: 'Human wording: webhook validation is partly implemented.',
              review_status: 'corrected' as const,
            }
          : finding,
      ),
    })

    const handover = buildHandover(input)

    expect(handover.markdown).toContain('Human wording: webhook validation is partly implemented.')
    expect(handover.markdown).toContain('[PARTIAL] Why was payment,validation logic changed?')
    expect(handover.stats.corrected).toBe(1)
    expect(handover.stats.accepted).toBe(5)
  })

  it('never claims deployment unless a record says so', () => {
    const documents = [buildHandover(demoInput()), buildFeatureBriefs(demoInput()), buildAgentContext(demoInput())]

    for (const document of documents) {
      const prose = document.markdown
        .split('\n')
        .filter((line) => !line.includes('Deployment: not evidenced'))
        .filter((line) => !line.includes('Do not assume deployment status'))
        .join('\n')
        .toLowerCase()

      for (const marker of DEPLOYMENT_MARKERS) {
        expect(prose).not.toContain(marker.toLowerCase())
      }
    }
  })

  it('uses the exact evidence-state wording', () => {
    const handover = buildHandover(demoInput()).markdown
    const agent = buildAgentContext(demoInput()).markdown

    expect(handover).toContain('Conflicting: Sources disagree, or an older record is outdated.')
    expect(handover).toContain('Partially verified: Some evidence exists. Completion is unconfirmed.')
    expect(handover).toContain('Unknown: No evidence found. Absence is not proof.')
    expect(agent).toContain('Supported by consistent evidence.')
    expect(agent).toContain('Some evidence exists. Completion is unconfirmed.')
    expect(agent).toContain('Sources disagree, or an older record is outdated.')
    expect(agent).toContain('No evidence found. Absence is not proof.')
  })

  it('states that the payment-validation reason is not established', () => {
    const handover = buildHandover(demoInput())
    const agent = buildAgentContext(demoInput())

    expect(handover.markdown).toContain('Not established in the records.')
    expect(agent.markdown).toContain('Not established in the records.')
    expect(handover.markdown).toContain('PR-008')
    expect(handover.markdown).not.toMatch(/because/i)
    expect(agent.markdown).not.toMatch(/because/i)
  })

  it('puts the Elasticsearch conflict under Do not trust in the agent file', () => {
    const markdown = buildAgentContext(demoInput()).markdown
    const distrust = section(markdown, 'Do not trust (outdated or conflicting)')

    expect(distrust).toContain('Do not rely on `DOC-001`')
    expect(distrust).toContain('Check `MEETING-002`, `ISSUE-005`')
  })

  it('gives every finding statement bullet its source refs', () => {
    const markdown = buildHandover(demoInput()).markdown

    for (const title of [
      'Needs attention',
      'In progress',
      'Unknown and open questions',
      'Verified',
      'Open work',
    ]) {
      const content = section(markdown, title)

      for (const line of content.split('\n')) {
        const trimmed = line.trim()

        if (!trimmed.startsWith('- ') || trimmed === '- None') {
          continue
        }

        expect(trimmed, `${title}: ${trimmed}`).toMatch(REF)
      }
    }
  })

  it('keeps a stable structure with empty input', () => {
    const empty = demoInput({ records: [], relations: [], reviewedFindings: [] })

    const handover = buildHandover(empty)
    const briefs = buildFeatureBriefs(empty)
    const agent = buildAgentContext(empty)

    expect(handover.markdown).toContain('# Developer handover: ShopSphere (Demo)')
    expect(handover.markdown).toContain('## Snapshot')
    expect(handover.markdown).toContain('## Evidence index')
    expect(handover.markdown).toContain('None')
    expect(briefs.markdown).toContain('## Unlinked records')
    expect(briefs.markdown).toContain('None')
    expect(agent.markdown).toContain('## Rules for agents')
    expect(agent.markdown).toContain('None')

    for (const document of [handover, briefs, agent]) {
      expect(document.markdown).not.toContain('undefined')
      expect(document.markdown).not.toContain('null')
      expect(document.markdown).not.toContain('[object Object]')
    }
  })

  it('changes the source hash only when included evidence changes', () => {
    const base = demoInput()
    const baseHash = computeSourceHash(base)

    expect(computeSourceHash(demoInput({ pendingCount: 9, rejectedCount: 4 }))).toBe(baseHash)

    const corrected = demoInput({
      reviewedFindings: base.reviewedFindings.map((finding, index) =>
        index === 0 ? { ...finding, effective_summary: 'Changed wording' } : finding,
      ),
    })
    expect(computeSourceHash(corrected)).not.toBe(baseHash)

    const changedRecord = demoInput({
      records: base.records.map((record, index) =>
        index === 0 ? { ...record, body: `${record.body} Extra sentence.` } : record,
      ),
    })
    expect(computeSourceHash(changedRecord)).not.toBe(baseHash)
  })

  it('builds feature briefs from connected work threads', () => {
    const markdown = buildFeatureBriefs(demoInput()).markdown

    expect(markdown).toContain('## Remove Elasticsearch dependency')
    expect(markdown).toContain('## Stripe webhook handling')
    expect(markdown).toContain('## Order confirmation emails')
    expect(markdown).toContain('Status: Open work remains.')
    expect(markdown).toContain('### Timeline')
    // DOC-001 has no record-level link, so it is listed once at the end.
    expect(markdown).toContain('## Unlinked records')
    expect(section(markdown, 'Unlinked records')).toContain('`DOC-001`')
  })

  it('never prints undefined, null or [object Object] for the demo', () => {
    for (const document of [
      buildHandover(demoInput()),
      buildFeatureBriefs(demoInput()),
      buildAgentContext(demoInput()),
    ]) {
      expect(document.markdown).not.toContain('undefined')
      expect(document.markdown).not.toContain('null')
      expect(document.markdown).not.toContain('[object Object]')
    }
  })
})
