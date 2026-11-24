import { useState, type ReactNode } from 'react'
import { Download, Plus, Search, Sparkles } from 'lucide-react'
import { useToast } from '@/hooks/useToast'
import { PageHeader, SectionHeader } from '@/components/ui/PageHeader'
import { PageGrid } from '@/components/layout/PageLayout'
import { ActivityHeatmap } from '@/components/overview/ActivityHeatmap'
import { AttentionFeed } from '@/components/overview/AttentionFeed'
import {
  DecisionsCard,
  HealthCard,
  OutputsCard,
  OverviewStats,
  ReviewQueueCard,
  WorkloadCard,
} from '@/components/overview/OverviewRail'
import { InboxPanel } from '@/components/inbox/InboxPanel'
import { MapPreviewFigure } from '@/components/project/MapPreview'
import { deriveInbox } from '@/lib/inbox/derive'
import type { ProjectFacts } from '@/lib/overview/types'
import { layoutMap } from '@/lib/map/layout'
import { EvidenceTrail, type EvidenceNode } from '@/components/nexum/EvidenceTrail'
import { FindingCard } from '@/components/nexum/FindingCard'
import { DecisionCard } from '@/components/decisions/DecisionCard'
import { LinkedText } from '@/components/nexum/LinkedText'
import { RecordChip } from '@/components/nexum/RecordChip'
import { RecordDrawer } from '@/components/nexum/RecordDrawer'
import { StateLegend } from '@/components/nexum/StateLegend'
import { Timeline, type TimelineItem } from '@/components/nexum/Timeline'
import { Avatar } from '@/components/ui/Avatar'
import { Badge, type BadgeVariant } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'
import { Checkbox } from '@/components/ui/Checkbox'
import { Chip } from '@/components/ui/Chip'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Divider } from '@/components/ui/Divider'
import { Drawer } from '@/components/ui/Drawer'
import { EmptyState } from '@/components/ui/EmptyState'
import { EvidenceBadge } from '@/components/ui/EvidenceBadge'
import { Illustration, type IllustrationName } from '@/components/ui/illustrations'
import { Input } from '@/components/ui/Input'
import { Kbd } from '@/components/ui/Kbd'
import { Modal } from '@/components/ui/Modal'
import { Progress } from '@/components/ui/Progress'
import { SegmentedBar } from '@/components/ui/SegmentedBar'
import { Select } from '@/components/ui/Select'
import { Skeleton } from '@/components/ui/Skeleton'
import { Sparkline, StatCard } from '@/components/ui/StatCard'
import { Switch } from '@/components/ui/Switch'
import { Tabs } from '@/components/ui/Tabs'
import { Textarea } from '@/components/ui/Textarea'
import { Tooltip } from '@/components/ui/Tooltip'
import { evidenceSegments, evidenceStateOrder } from '@/lib/evidence'
import { formatCount, padCount } from '@/lib/format'
import type { RecordDetail } from '@/types/records'
import type { EvidenceState } from '@/types'

/**
 * Dev-only fixtures. Real UI never imports these; the gallery is excluded from
 * production builds.
 */
const GALLERY_FACTS: ProjectFacts = {
  id: 'gallery-project',
  name: 'ShopSphere',
  activityAt: '2026-11-20T00:00:00.000Z',
  records: [
    {
      refId: 'ARCH-001',
      type: 'document',
      title: 'System architecture',
      body: 'Search depends on ISSUE-005 and PR-007.',
      metadata: null,
      status: 'published',
      owner: 'Asha',
      occurredAt: '2026-11-04T09:00:00.000Z',
      updatedAt: '2026-11-18T09:00:00.000Z',
    },
    {
      refId: 'ISSUE-005',
      type: 'issue',
      title: 'Remove Elasticsearch',
      body: null,
      metadata: null,
      status: 'in progress',
      owner: 'Asha',
      occurredAt: '2026-11-05T09:00:00.000Z',
      updatedAt: '2026-11-19T09:00:00.000Z',
    },
    {
      refId: 'PR-007',
      type: 'pr',
      title: 'Move search to Postgres',
      body: 'Closes ISSUE-005.',
      metadata: null,
      status: 'merged',
      owner: 'Mika',
      occurredAt: '2026-11-12T09:00:00.000Z',
      updatedAt: '2026-11-12T09:00:00.000Z',
    },
    {
      refId: 'TASK-009',
      type: 'task',
      title: 'Backfill search index',
      body: null,
      metadata: null,
      status: 'open',
      owner: null,
      occurredAt: '2026-11-15T09:00:00.000Z',
      updatedAt: '2026-11-15T09:00:00.000Z',
    },
  ],
  findings: [
    {
      id: 'f1',
      title: 'Architecture still lists Elasticsearch',
      state: 'conflicting',
      reviewStatus: 'pending',
      resolvedAt: null,
      createdAt: '2026-11-06T09:00:00.000Z',
      updatedAt: '2026-11-06T09:00:00.000Z',
    },
    {
      id: 'f2',
      title: 'Search migration verified',
      state: 'verified',
      reviewStatus: 'accepted',
      resolvedAt: null,
      createdAt: '2026-11-07T09:00:00.000Z',
      updatedAt: '2026-11-10T09:00:00.000Z',
    },
    {
      id: 'f3',
      title: 'Rollback plan unclear',
      state: 'unknown',
      reviewStatus: 'pending',
      resolvedAt: null,
      createdAt: '2026-11-08T09:00:00.000Z',
      updatedAt: '2026-11-08T09:00:00.000Z',
    },
  ],
  documents: [
    {
      kind: 'handover',
      status: 'accepted',
      version: 2,
      generatedAt: '2026-11-10T09:00:00.000Z',
      sourceHash: 'hash-handover',
      stale: false,
    },
    {
      kind: 'feature_doc',
      status: 'draft',
      version: 1,
      generatedAt: '2026-11-16T09:00:00.000Z',
      sourceHash: 'hash-feature',
      stale: true,
    },
  ],
  latestRecordChange: '2026-11-19T09:00:00.000Z',
  latestRun: {
    id: 'gallery-run',
    status: 'failed',
    finishedAt: '2026-11-17T09:00:00.000Z',
    error: 'engine timeout',
  },
  reviews: { pending: 2, accepted: 4, corrected: 1, rejected: 1, needsRereview: 2, total: 9 },
  decisions: {
    candidates: 4,
    accepted: 2,
    openAccepted: 1,
    openCandidates: 2,
    rejected: 0,
    superseded: 0,
    codeRecorded: 1,
    lastDetectedAt: '2026-11-18T09:00:00.000Z',
  },
}

const GALLERY_INBOX = deriveInbox([GALLERY_FACTS])

const GALLERY_MAP = layoutMap(
  [
    { ref: 'ARCH-001', type: 'document', title: 'Architecture', links: 2, state: 'verified' },
    { ref: 'ISSUE-005', type: 'issue', title: 'Remove Elasticsearch', links: 2, state: 'conflicting' },
    { ref: 'PR-007', type: 'pr', title: 'Postgres search', links: 2, state: 'verified' },
    { ref: 'TASK-009', type: 'task', title: 'Backfill index', links: 1, state: null },
  ],
  [
    { a: 'ARCH-001', b: 'ISSUE-005', blocked: false },
    { a: 'ISSUE-005', b: 'PR-007', blocked: false },
    { a: 'PR-007', b: 'TASK-009', blocked: true },
    { a: 'ARCH-001', b: 'PR-007', blocked: false, kind: 'finding', state: 'conflicting' },
  ],
  { width: 640, height: 320, iterations: 50 },
)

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
  { label: 'Document', refId: 'ARCH-001', excerpt: 'Elasticsearch is part of the architecture.' },
  {
    label: 'Discussion',
    refId: 'MEETING-002',
    excerpt: 'Decision: decommission Elasticsearch.',
    stance: 'contradicts',
  },
  { label: 'Issue tracking', refId: 'ISSUE-005', excerpt: 'Remove Elasticsearch and move to Postgres.' },
  { label: 'Merged code', refId: 'PR-005', excerpt: 'Removes the client and the index jobs.' },
  { label: 'Code evidence', refId: 'COMMIT-005', excerpt: 'Remove Elasticsearch client and index jobs.' },
]

const TIMELINE: TimelineItem[] = FIXTURES.map((fixture) => ({
  refId: fixture.refId,
  type: fixture.type,
  title: fixture.title,
  status: fixture.status,
  occurredAt: fixture.occurredAt,
}))

const CHIP_REFS = ['ARCH-001', 'MEETING-002', 'ISSUE-005', 'TASK-009', 'PR-005', 'COMMIT-005']

const BADGE_VARIANTS: BadgeVariant[] = [
  'neutral',
  'primary',
  'gold',
  'verified',
  'partial',
  'conflicting',
  'unknown',
]

const SWATCHES = [
  { label: 'bg', className: 'bg-bg' },
  { label: 'surface', className: 'bg-surface' },
  { label: 'surface-2', className: 'bg-surface-2' },
  { label: 'surface-3', className: 'bg-surface-3' },
  { label: 'primary', className: 'bg-primary' },
  { label: 'gold', className: 'bg-gold' },
  { label: 'verified', className: 'bg-evidence-verified' },
  { label: 'partial', className: 'bg-evidence-partial' },
  { label: 'conflicting', className: 'bg-evidence-conflicting' },
  { label: 'unknown', className: 'bg-evidence-unknown' },
]

const EMPTY_STATES: { name: IllustrationName; title: string; description: string }[] = [
  { name: 'projects', title: 'No projects', description: 'Create a project to start tracking continuity.' },
  { name: 'records', title: 'No records', description: 'Upload files to turn them into records.' },
  { name: 'findings', title: 'No findings yet', description: 'Run analysis to compare your records.' },
  { name: 'clean', title: 'Clean analysis', description: 'Every rule passed on the latest run.' },
  { name: 'claims', title: 'No claims', description: 'Claims appear once records are compared.' },
  { name: 'outputs', title: 'No outputs', description: 'Generate a handover from reviewed findings.' },
  { name: 'repositories', title: 'No repositories', description: 'Connect a repository to ingest commits.' },
  { name: 'search', title: 'No search results', description: 'Try a different query or filter.' },
  { name: 'notFound', title: '404', description: 'The page does not exist or has moved.' },
]

interface GalleryRow {
  id: string
  ref: string
  title: string
  owner: string
  state: EvidenceState
}

const TABLE_ROWS: GalleryRow[] = [
  { id: 'r1', ref: 'ARCH-001', title: 'System Architecture', owner: 'Asha', state: 'conflicting' },
  { id: 'r2', ref: 'ISSUE-009', title: 'Stripe webhook retries', owner: 'Ravi', state: 'partial' },
  { id: 'r3', ref: 'PR-008', title: 'Payment validation', owner: 'Ravi', state: 'unknown' },
  { id: 'r4', ref: 'ISSUE-005', title: 'Remove Elasticsearch', owner: 'Asha', state: 'verified' },
]

const TABLE_COLUMNS: DataTableColumn<GalleryRow>[] = [
  {
    key: 'ref',
    header: 'Ref',
    render: (row) => <span className="font-mono text-xs text-text">{row.ref}</span>,
    sortValue: (row) => row.ref,
    cellTitle: (row) => row.ref,
  },
  {
    key: 'title',
    header: 'Title',
    render: (row) => row.title,
    sortValue: (row) => row.title,
    cellTitle: (row) => row.title,
  },
  {
    key: 'owner',
    header: 'Owner',
    render: (row) => row.owner,
    sortValue: (row) => row.owner,
  },
  {
    key: 'state',
    header: 'Evidence',
    render: (row) => <EvidenceBadge state={row.state} />,
    sortValue: (row) => row.state,
  },
]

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
      <SectionHeader title={title} description={description} />
      {children}
    </section>
  )
}

export default function DevGallery() {
  const { toast } = useToast()
  const [openRef, setOpenRef] = useState<string | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [panelOpen, setPanelOpen] = useState(false)
  const [tabs, setTabs] = useState('all')
  const [selectedRow, setSelectedRow] = useState<string | null>('r2')
  const [checked, setChecked] = useState(true)
  const [switched, setSwitched] = useState(true)
  const [selectValue, setSelectValue] = useState('conflicting')

  const open = (refId: string) => {
    setOpenRef(refId)
    setDrawerOpen(true)
  }

  const record = openRef ? (FIXTURES.find((item) => item.refId === openRef) ?? null) : null

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="Design system"
        title="Component gallery"
        description="Dev only: fixtures, not real findings. Every component and state below uses the shared tokens."
        actions={<Badge variant="gold">Dev only</Badge>}
      />

      <Section
        title="Tokens"
        description="Charcoal layers, dusty purple for interaction, gold for the highlight of the moment, evidence colours only for evidence."
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {SWATCHES.map((swatch) => (
            <div key={swatch.label} className="rounded-md border border-border bg-surface p-2">
              <span className={`block h-10 rounded-sm border border-border ${swatch.className}`} />
              <p className="mt-1.5 font-mono text-micro text-text-muted">{swatch.label}</p>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-4 rounded-md border border-border bg-surface p-4">
          <div>
            <p className="eyebrow">Display</p>
            <p className="text-display font-semibold text-text">40 / 44</p>
          </div>
          <div>
            <p className="eyebrow">Heading</p>
            <p className="text-h2 font-semibold text-text">20 / 28</p>
          </div>
          <div>
            <p className="eyebrow">Body</p>
            <p className="text-body text-text">14 / 22</p>
          </div>
          <div>
            <p className="eyebrow">Small</p>
            <p className="text-small text-text-muted">12.5 / 18</p>
          </div>
          <div>
            <p className="eyebrow">Ref</p>
            <p className="font-mono text-small text-text">ISSUE-{padCount(7, 3)}</p>
          </div>
        </div>
      </Section>

      <Section
        title="Buttons"
        description="Primary action, secondary, ghost, danger and the gold attention variant. Hover, focus and press are live; disabled and loading shown."
      >
        <div className="flex flex-wrap items-center gap-2">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Button variant="attention">Needs review</Button>
          <Button disabled>Disabled</Button>
          <Button loading>Loading</Button>
          <Button iconOnly aria-label="Add project">
            <Plus aria-hidden className="h-4 w-4" />
          </Button>
          <Button variant="secondary" iconOnly aria-label="Download">
            <Download aria-hidden className="h-4 w-4" />
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm">Small</Button>
          <Button size="md">Medium</Button>
          <Button size="lg">Large</Button>
          <Button variant="secondary" loading>
            Saving
          </Button>
        </div>
      </Section>

      <Section title="Form controls" description="Recessed fields with purple focus glow, helper text and error state.">
        <div className="grid gap-4 rounded-lg border border-border bg-surface p-4 sm:grid-cols-2">
          <Input label="Project name" placeholder="ShopSphere" hint="Shown across the workspace." />
          <Input
            label="Slack channel"
            placeholder="#continuity"
            prefix={<Search aria-hidden className="h-4 w-4" />}
            suffix={<Kbd>⌘K</Kbd>}
          />
          <Input label="Owner" defaultValue="Asha" error="This owner is not in the workspace." />
          <Input label="Read only" defaultValue="NEXUM" disabled />
          <Textarea label="Description" placeholder="What this project covers…" hint="Two lines max in cards." />
          <Textarea label="Decision note" defaultValue="Decommission Elasticsearch." error="A decision needs a rationale." />
          <Select
            label="Evidence filter"
            value={selectValue}
            onChange={setSelectValue}
            options={evidenceStateOrder.map((state) => ({ value: state, label: state }))}
            hint="Keyboard: arrows, Home/End, Enter, Escape."
          />
          <Select
            label="No selection"
            value=""
            onChange={() => undefined}
            options={[]}
            placeholder="Nothing available"
            disabled
          />
          <div className="space-y-3">
            <Checkbox
              label="Include pending review"
              description="Only accepted findings become facts."
              checked={checked}
              onChange={(event) => setChecked(event.target.checked)}
            />
            <Checkbox label="Disabled option" checked={false} disabled readOnly />
          </div>
          <div className="space-y-3">
            <Switch
              label="Stale banner"
              description="Gold is allowed on stale banners."
              checked={switched}
              onChange={setSwitched}
            />
            <Switch label="Disabled switch" checked={false} onChange={() => undefined} disabled />
          </div>
        </div>
      </Section>

      <Section title="Badges and chips" description="Tinted fills. Evidence variants carry evidence meaning only.">
        <div className="flex flex-wrap items-center gap-2">
          {BADGE_VARIANTS.map((variant) => (
            <Badge key={variant} variant={variant}>
              {variant}
            </Badge>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Chip variant="primary" icon={<Sparkles aria-hidden className="h-3 w-3" />}>
            Filter: conflicting
          </Chip>
          <Chip variant="gold" selected>
            Needs review
          </Chip>
          <Chip onRemove={() => undefined} removeLabel="Remove filter">
            Removable
          </Chip>
          <Chip onClick={() => undefined}>Clickable</Chip>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {evidenceStateOrder.map((state) => (
            <EvidenceBadge key={state} state={state} />
          ))}
        </div>
      </Section>

      <Section title="Tabs, keys and progress">
        <Tabs
          aria-label="Gallery tabs"
          value={tabs}
          onChange={setTabs}
          items={[
            { id: 'all', label: 'All', badge: 14 },
            { id: 'pending', label: 'Needs review', badge: 3 },
            { id: 'accepted', label: 'Accepted' },
            { id: 'rejected', label: 'Rejected' },
          ]}
        />
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-surface p-4">
          <span className="text-small text-text-muted">Shortcut</span>
          <Kbd>⌘</Kbd>
          <Kbd>K</Kbd>
          <Divider orientation="vertical" className="h-5" />
          <Tooltip content="Tooltips wait 150ms and never clip.">
            <Button variant="secondary" size="sm">
              Hover me
            </Button>
          </Tooltip>
          <div className="w-40">
            <Progress value={64} label="Review progress" />
          </div>
          <div className="w-40">
            <Progress value={38} label="Handover coverage" tone="gold" />
          </div>
        </div>
        <Divider label="Section divider" />
      </Section>

      <Section title="Cards and stats" description="Interactive cards lift 1px and slide their arrow. Numbers are tabular.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Card>
            <CardContent>
              <p className="eyebrow">Static card</p>
              <p className="mt-1 text-sm text-text-muted">Default surface with e1 elevation.</p>
            </CardContent>
          </Card>
          <Card interactive onClick={() => undefined}>
            <CardContent>
              <p className="eyebrow">Interactive</p>
              <p className="mt-1 text-sm text-text">Hover for border, lift and arrow.</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent>
              <p className="eyebrow">Loading</p>
              <div className="mt-3 space-y-2">
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-2/3" />
                <Skeleton className="h-8 w-24" />
              </div>
            </CardContent>
          </Card>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Records" value={1284} hint="Across 3 sources" />
          <StatCard label="Findings" value={42} hint="Reviewed facts" tone="primary" />
          <StatCard label="Open conflicts" value={2} hint="Needs review" tone="gold" />
          <StatCard
            label="Accepted"
            value={formatCount(31)}
            footer={<Sparkline data={[2, 4, 3, 6, 5, 8, 7, 9]} label="Accepted findings trend" />}
          />
        </div>
      </Section>

      <Section title="Evidence bar and legend">
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-md border border-border bg-surface p-4">
            <SegmentedBar
              label="Evidence mix"
              segments={evidenceSegments({ verified: 6, partial: 3, conflicting: 2, unknown: 1 })}
            />
            <div className="mt-4">
              <StateLegend counts={{ verified: 6, partial: 3, conflicting: 2, unknown: 1 }} />
            </div>
          </div>
          <div className="space-y-3 rounded-md border border-border bg-surface p-4">
            <Sparkline data={[1, 3, 2, 5, 4, 6, 5, 7, 6, 8]} label="Weekly activity" tone="primary" />
            <Sparkline data={[4, 4, 3, 3, 2, 2, 1, 1]} label="Open conflicts trend" tone="gold" />
            <Sparkline data={[1, 2, 2, 4, 5, 5, 7, 8]} label="Verified records trend" tone="verified" />
          </div>
        </div>
      </Section>

      <Section title="Avatars" description="Initials on a gradient derived deterministically from the handle.">
        <div className="flex items-center gap-3 rounded-md border border-border bg-surface p-4">
          <Avatar name="Asha Rao" handle="asha" size="sm" />
          <Avatar name="Asha Rao" handle="asha" size="md" />
          <Avatar name="Ravi Kumar" handle="ravi" size="lg" />
          <Avatar name="NEXUM" handle="nexum" size="lg" />
        </div>
      </Section>

      <Section
        title="Data table"
        description="Sticky header, sortable columns, density toggle remembered in localStorage, gold marker on the selected row."
      >
        <DataTable
          ariaLabel="Gallery records"
          columns={TABLE_COLUMNS}
          rows={TABLE_ROWS}
          getRowId={(row) => row.id}
          selectedId={selectedRow}
          onRowClick={(row) => setSelectedRow(row.id)}
          densityKey="nexum.galleryDensity"
        />
      </Section>

      <Section title="Overlays" description="Modal scale-in, drawer slide, toast stack with auto-dismiss progress.">
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setModalOpen(true)}>
            Open modal
          </Button>
          <Button variant="secondary" onClick={() => setPanelOpen(true)}>
            Open drawer
          </Button>
          <Button
            variant="secondary"
            onClick={() => toast({ title: 'Saved', description: 'The draft was saved.', variant: 'success' })}
          >
            Show success toast
          </Button>
          <Button
            variant="secondary"
            onClick={() =>
              toast({
                title: 'Could not save',
                description: 'The document was approved after you opened it.',
                variant: 'error',
              })
            }
          >
            Show error toast
          </Button>
        </div>
      </Section>

      <Section title="Empty states" description="Line art in currentColor with one gold node.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {EMPTY_STATES.map((item) => (
            <EmptyState
              key={item.name}
              illustration={item.name}
              title={item.title}
              description={item.description}
            />
          ))}
        </div>
      </Section>

      <Section title="Illustrations" description="Under 3KB each, currentColor strokes.">
        <div className="flex flex-wrap gap-4 rounded-md border border-border bg-surface p-4 text-primary opacity-80">
          {EMPTY_STATES.map((item) => (
            <Illustration key={item.name} name={item.name} />
          ))}
        </div>
      </Section>

      <Section title="RecordChip" description="Monospace ref with a type icon. The last chip is unknown and not clickable.">
        <div className="flex flex-wrap gap-2">
          {CHIP_REFS.map((refId) => (
            <RecordChip key={refId} refId={refId} onOpen={open} />
          ))}
          <RecordChip refId="DOC-999" known={false} />
        </div>
      </Section>

      <Section title="LinkedText" description="References inside prose become chips.">
        <div className="rounded-lg border border-border bg-surface p-4">
          <LinkedText text={FIXTURES[0].body ?? ''} onOpen={open} />
        </div>
      </Section>

      <Section title="EvidenceTrail" description="Document to code evidence with a conflicting connector.">
        <div className="rounded-lg border border-border bg-bg p-4">
          <EvidenceTrail nodes={TRAIL} onOpen={open} />
        </div>
      </Section>

      <Section title="FindingCard" description="Conflicting finding for the Elasticsearch scenario.">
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
        <Section title="StateLegend" description="The four evidence states with their exact wording.">
          <div className="rounded-lg border border-border bg-surface p-4">
            <StateLegend counts={{ verified: 0, partial: 0, conflicting: 0, unknown: 0 }} />
          </div>
        </Section>

        <Section title="Timeline" description="Date-ordered records.">
          <div className="rounded-lg border border-border bg-surface p-4">
            <Timeline items={TIMELINE} onOpen={open} />
          </div>
        </Section>
      </div>

      <Section title="Decisions" description="Decision cards in each status and kind.">
        <div className="space-y-3">
          <DecisionCard
            item={{
              id: 'gallery-decided',
              projectId: 'gallery',
              kind: 'decided',
              status: 'accepted',
              title: 'Decommission Elasticsearch and move search to Postgres',
              summary: 'Move product search to Postgres full-text.',
              rationale: 'Hosting cost exceeded usage.',
              decidedAt: '2026-03-10',
              owner: 'Asha',
              strength: 'strong',
              origin: 'detected',
              subject: 'elasticsearch',
              evidenceHash: 'gallery-hash',
              supersededBy: null,
              supersededByTitle: null,
              reviewNote: null,
              reviewedAt: null,
              resolvedAt: null,
              createdAt: '2026-03-01',
              updatedAt: '2026-03-01',
              sources: [
                {
                  recordId: 'MEETING-002',
                  refId: 'MEETING-002',
                  type: 'meeting',
                  title: 'Search cost review',
                  status: 'held',
                  owner: 'Asha',
                  occurredAt: '2026-03-04T09:00:00.000Z',
                  excerpt: 'Decision: decommission Elasticsearch.',
                  label: null,
                  position: 0,
                  role: 'source',
                },
              ],
              implementation: [
                {
                  recordId: 'PR-005',
                  refId: 'PR-005',
                  type: 'pr',
                  title: 'Remove Elasticsearch',
                  status: 'merged',
                  owner: 'Asha',
                  occurredAt: '2026-03-11T09:00:00.000Z',
                  excerpt: null,
                  label: null,
                  position: 0,
                  role: 'implementation',
                },
              ],
              implementationStatus: 'code_recorded',
              caveat: 'Decided in the records. Code may be merged, but merged code is not evidence of deployment.',
              relatedFindings: [],
            }}
            selected={false}
            onOpen={() => undefined}
            onAccept={() => undefined}
            onEdit={() => undefined}
            onReject={() => undefined}
            onSupersede={() => undefined}
            onOpenRef={() => undefined}
            onOpenFinding={() => undefined}
          />
          <DecisionCard
            item={{
              id: 'gallery-open',
              projectId: 'gallery',
              kind: 'open',
              status: 'candidate',
              title: 'Should idempotency keys be required for all payment webhooks?',
              summary: null,
              rationale: null,
              decidedAt: null,
              owner: 'Kavya',
              strength: 'weak',
              origin: 'detected',
              subject: 'idempotency',
              evidenceHash: null,
              supersededBy: null,
              supersededByTitle: null,
              reviewNote: null,
              reviewedAt: null,
              resolvedAt: null,
              createdAt: '2026-03-01',
              updatedAt: '2026-03-01',
              sources: [],
              implementation: [],
              implementationStatus: 'none',
              caveat: null,
              relatedFindings: [],
            }}
            selected={false}
            onOpen={() => undefined}
            onAccept={() => undefined}
            onEdit={() => undefined}
            onReject={() => undefined}
            onSupersede={() => undefined}
            onOpenRef={() => undefined}
            onOpenFinding={() => undefined}
          />
        </div>
      </Section>

      <Section
        title="Overview & Inbox"
        description="Command-center stats, rail cards, heatmap, map preview and the inbox panel (fixtures only)."
      >
        <div className="space-y-6">
          <OverviewStats facts={GALLERY_FACTS} findingsHref="#" decisionsHref="#" />
          <PageGrid
            main={
              <>
                <div className="rounded-lg border border-border bg-surface p-4">
                  <p className="eyebrow mb-2">Needs your attention</p>
                  <AttentionFeed items={GALLERY_INBOX} hideProject />
                </div>
                <div className="rounded-lg border border-border bg-surface p-4">
                  <p className="eyebrow mb-2">Project activity</p>
                  <ActivityHeatmap
                    records={GALLERY_FACTS.records}
                    findings={GALLERY_FACTS.findings}
                    decisions={GALLERY_FACTS.decisions}
                  />
                </div>
                <div className="space-y-2">
                  <p className="eyebrow">Knowledge map preview</p>
                  <MapPreviewFigure nodes={GALLERY_MAP.nodes} edges={GALLERY_MAP.edges} />
                  <p className="text-xs text-muted">
                    Static layout: node colour is record type, rings show the worst open finding state.
                  </p>
                </div>
              </>
            }
            rail={
              <>
                <HealthCard facts={GALLERY_FACTS} />
                <ReviewQueueCard facts={GALLERY_FACTS} findingsHref="#" />
                <DecisionsCard facts={GALLERY_FACTS} />
                <OutputsCard facts={GALLERY_FACTS} outputsHref="#" />
                <WorkloadCard facts={GALLERY_FACTS} />
              </>
            }
          />
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="max-w-[360px]">
              <p className="eyebrow mb-2">Inbox panel</p>
              <InboxPanel
                items={GALLERY_INBOX}
                seen={new Set([GALLERY_INBOX[0]?.fingerprint ?? ''])}
                onMark={() => undefined}
                onMarkAll={() => undefined}
              />
            </div>
            <div className="max-w-[360px]">
              <p className="eyebrow mb-2">Inbox empty and loading</p>
              <div className="space-y-3">
                <InboxPanel items={[]} seen={new Set()} />
                <InboxPanel items={[]} seen={new Set()} loading />
              </div>
            </div>
          </div>
        </div>
      </Section>

      <Section title="Sidebar" description="Expanded, collapsed, empty and populated states (fixtures only).">
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-md border border-border bg-surface p-3">
            <p className="eyebrow mb-2">Expanded</p>
            <div className="w-[240px] space-y-1">
              <div className="flex h-9 items-center gap-3 rounded-sm bg-primary-fill px-3 text-sm text-primary">
                <span className="h-2 w-2 rounded-full bg-gold" /> ShopSphere
              </div>
              <div className="flex h-9 items-center gap-3 rounded-sm px-3 text-sm text-text-muted">
                <span className="h-2 w-2 rounded-full bg-text-faint" /> Empty project
              </div>
              <p className="px-3 py-2 text-fine text-text-faint">Pin projects, findings or documents for quick access.</p>
              <p className="px-3 py-2 text-fine text-text-faint">Things you open will show up here.</p>
            </div>
          </div>
          <div className="rounded-md border border-border bg-surface p-3">
            <p className="eyebrow mb-2">Collapsed</p>
            <div className="flex w-[72px] flex-col items-center gap-1">
              <span className="flex h-9 w-9 items-center justify-center rounded-sm text-text-muted">N</span>
              <span className="flex h-9 w-9 items-center justify-center rounded-sm text-text-muted">⋯</span>
            </div>
          </div>
        </div>
      </Section>

      <Section title="RecordDrawer" description="Escape closes it, Tab is trapped, and refs inside the body stay clickable.">
        <Button variant="secondary" onClick={() => open('ARCH-001')}>
          Open ARCH-001 drawer
        </Button>
      </Section>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Approve document"
        description="Approving locks this version. Later regenerations create a new version."
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={() => setModalOpen(false)}>
              Approve
            </Button>
          </>
        }
      >
        <p className="text-sm text-text-muted">
          The backdrop blurs 6px, focus is trapped and returns to the trigger on close.
        </p>
      </Modal>

      <Drawer
        open={panelOpen}
        onClose={() => setPanelOpen(false)}
        title="Record detail"
        description="Same focus rules as the modal, sliding from the right."
        footer={
          <Button variant="secondary" size="sm" onClick={() => setPanelOpen(false)}>
            Close
          </Button>
        }
      >
        <p className="text-sm text-text-muted">
          Drawers use the drawer z-index token, lock scroll and close on Escape.
        </p>
      </Drawer>

      <RecordDrawer
        open={drawerOpen}
        record={record}
        onClose={() => setDrawerOpen(false)}
        onOpenRef={open}
      />
    </div>
  )
}
