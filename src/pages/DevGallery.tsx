import { useState, type ReactNode } from 'react'
import { PageHeading } from '@/components/layout/PageHeading'
import { EvidenceTrail, type EvidenceNode } from '@/components/nexum/EvidenceTrail'
import { FindingCard } from '@/components/nexum/FindingCard'
import { LinkedText } from '@/components/nexum/LinkedText'
import { RecordChip } from '@/components/nexum/RecordChip'
import { RecordDrawer } from '@/components/nexum/RecordDrawer'
import { StateLegend } from '@/components/nexum/StateLegend'
import { Timeline, type TimelineItem } from '@/components/nexum/Timeline'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import type { RecordDetail } from '@/types/records'

/**
 * Dev-only fixtures. Real UI never imports these; the gallery is excluded from
 * production builds.
 */
const FIXTURES: RecordDetail[] = [
  {
    refId: 'ARCH-001',
    type: 'document',
    title: 'System Architecture',
    status: 'published',
    owner: 'Asha',
    occurredAt: '2026-01-10T09:00:00.000Z',
    body: 'ShopSphere runs a React storefront backed by a Node API. Elasticsearch is part of the architecture and powers product search. MEETING-002 covers the later search review.',
    related: ['ARCH-002', 'MEETING-002'],
    metadata: { related: [], blocked_by: [] },
    sourceName: 'demo-seed',
  },
  {
    refId: 'MEETING-002',
    type: 'meeting',
    title: 'Search cost review',
    status: 'held',
    owner: 'Asha',
    occurredAt: '2026-03-04T09:00:00.000Z',
    body: 'Reviewed Elasticsearch hosting cost against actual usage. Decision: decommission Elasticsearch and move product search to Postgres full-text search. Cleanup is tracked in ISSUE-005.',
    related: ['ISSUE-005'],
    metadata: { related: [], blocked_by: [] },
    sourceName: 'demo-seed',
  },
  {
    refId: 'ISSUE-005',
    type: 'issue',
    title: 'Remove Elasticsearch',
    status: 'closed',
    owner: 'Asha',
    occurredAt: '2026-03-10T09:00:00.000Z',
    body: 'Following MEETING-002, remove Elasticsearch and move product search to Postgres full-text. The client and index jobs are removed in PR-005.',
    related: ['MEETING-002', 'PR-005'],
    metadata: { related: [], blocked_by: [] },
    sourceName: 'demo-seed',
  },
  {
    refId: 'PR-005',
    type: 'pr',
    title: 'Remove Elasticsearch',
    status: 'merged',
    owner: 'Asha',
    occurredAt: '2026-03-11T09:00:00.000Z',
    body: 'Removes the Elasticsearch client from the API and deletes the index jobs. Product search now runs against Postgres full-text. See ISSUE-005.',
    related: ['ISSUE-005', 'COMMIT-005'],
    metadata: { related: [], blocked_by: [] },
    sourceName: 'demo-seed',
  },
  {
    refId: 'COMMIT-005',
    type: 'commit',
    title: 'Remove Elasticsearch client and index jobs',
    status: 'committed',
    owner: 'Asha',
    occurredAt: '2026-03-14T09:00:00.000Z',
    body: 'Commit message: Remove Elasticsearch client and index jobs. Author: Asha. See PR-005.',
    related: ['PR-005'],
    metadata: { related: [], blocked_by: [] },
    sourceName: 'demo-seed',
  },
]

const TRAIL: EvidenceNode[] = [
  {
    label: 'Document',
    refId: 'ARCH-001',
    excerpt: 'Elasticsearch is part of the architecture.',
  },
  {
    label: 'Discussion',
    refId: 'MEETING-002',
    excerpt: 'Decision: decommission Elasticsearch.',
    stance: 'contradicts',
  },
  {
    label: 'Issue tracking',
    refId: 'ISSUE-005',
    excerpt: 'Remove Elasticsearch and move to Postgres.',
  },
  {
    label: 'Merged code',
    refId: 'PR-005',
    excerpt: 'Removes the client and the index jobs.',
  },
  {
    label: 'Code evidence',
    refId: 'COMMIT-005',
    excerpt: 'Remove Elasticsearch client and index jobs.',
  },
]

const TIMELINE: TimelineItem[] = FIXTURES.map((fixture) => ({
  refId: fixture.refId,
  type: fixture.type,
  title: fixture.title,
  status: fixture.status,
  occurredAt: fixture.occurredAt,
}))

const CHIP_REFS = ['ARCH-001', 'MEETING-002', 'ISSUE-005', 'TASK-009', 'PR-005', 'COMMIT-005']

function Section({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-sm font-semibold text-text">{title}</h2>
        {description && <p className="text-xs text-muted">{description}</p>}
      </div>
      {children}
    </section>
  )
}

export default function DevGallery() {
  const [openRef, setOpenRef] = useState<string | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)

  const open = (refId: string) => {
    setOpenRef(refId)
    setDrawerOpen(true)
  }

  const record = openRef ? (FIXTURES.find((item) => item.refId === openRef) ?? null) : null

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <PageHeading
          title="Component gallery"
          description="Dev only: fixtures, not real findings."
        />
        <Badge variant="accent">Dev only</Badge>
        <p className="max-w-2xl text-sm text-muted">
          Every component below is props-driven and uses static fixtures defined in this file. None
          of it is linked from the app and none of it ships in production.
        </p>
      </div>

      <Section
        title="RecordChip"
        description="Monospace ref with a type icon. The last chip is unknown and not clickable."
      >
        <div className="flex flex-wrap gap-2">
          {CHIP_REFS.map((refId) => (
            <RecordChip key={refId} refId={refId} onOpen={open} />
          ))}
          <RecordChip refId="DOC-999" known={false} />
        </div>
      </Section>

      <Section title="LinkedText" description="References inside prose become chips.">
        <div className="rounded-xl border border-border bg-surface p-4">
          <LinkedText text={FIXTURES[0].body ?? ''} onOpen={open} />
        </div>
      </Section>

      <Section
        title="EvidenceTrail"
        description="Document -> discussion -> issue -> merged code -> code evidence, with a conflicting connector."
      >
        <div className="rounded-xl border border-border bg-bg p-4">
          <EvidenceTrail nodes={TRAIL} onOpen={open} />
        </div>
      </Section>

      <Section
        title="FindingCard"
        description="Conflicting finding for the Elasticsearch scenario."
      >
        <FindingCard
          finding={{
            id: 'gallery-finding',
            project_id: 'gallery',
            type: 'outdated_doc',
            title: 'Architecture still claims Elasticsearch after its removal',
            summary:
              'ARCH-001 describes Elasticsearch as part of the architecture, while four later records show it was removed. No record evidences a deployment of the removal.',
            state: 'conflicting',
            recommended_action:
              'Update ARCH-001 to remove Elasticsearch and document the Postgres full-text search. Do not claim the removal was deployed.',
            review_status: 'pending',
            created_at: '2026-03-01T00:00:00.000Z',
            rule_id: 'outdated_doc',
            subject: 'ARCH-001',
            fingerprint: 'gallery',
            evidence_hash: 'gallery-hash',
            reasoning: [],
            open_questions: [],
            caveats: [],
            needs_rereview: false,
            resolved_at: null,
            run_id: null,
            updated_at: '2026-03-01T00:00:00.000Z',
            reviewed_at: null,
            reviewed_by: null,
            human_state: null,
            human_summary: null,
          }}
          trail={TRAIL}
          onOpen={open}
        />
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section
          title="StateLegend"
          description="The four evidence states with their exact wording."
        >
          <div className="rounded-xl border border-border bg-surface p-4">
            <StateLegend counts={{ verified: 0, partial: 0, conflicting: 0, unknown: 0 }} />
          </div>
        </Section>

        <Section title="Timeline" description="Date-ordered records.">
          <div className="rounded-xl border border-border bg-surface p-4">
            <Timeline items={TIMELINE} onOpen={open} />
          </div>
        </Section>
      </div>

      <Section
        title="RecordDrawer"
        description="Escape closes it, Tab is trapped, and refs inside the body stay clickable."
      >
        <Button variant="secondary" onClick={() => open('ARCH-001')}>
          Open ARCH-001 drawer
        </Button>
      </Section>

      <RecordDrawer
        open={drawerOpen}
        record={record}
        onClose={() => setDrawerOpen(false)}
        onOpenRef={open}
      />
    </div>
  )
}
