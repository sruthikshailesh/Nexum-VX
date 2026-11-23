export interface ShopsphereSeedRecord {
  ref_id: string
  type: string
  title: string
  status?: string | null
  owner: string
  date?: string | null
  content: string
  references?: string[]
  blocked_by?: string[]
}

export const SHOPSPHERE_SEED: ShopsphereSeedRecord[] = [
  {
    ref_id: 'DOC-001',
    type: 'document',
    title: 'Architecture overview',
    status: 'published',
    owner: 'Meera',
    date: '2026-01-15',
    content:
      'Elasticsearch is part of the architecture. Product search is served by Elasticsearch. Payments go through Stripe.',
  },
  {
    ref_id: 'MEETING-002',
    type: 'meeting',
    title: 'Search stack review',
    owner: 'Arjun',
    date: '2026-03-10',
    content: 'Team discusses decommissioning Elasticsearch in favour of Postgres full-text search.',
  },
  {
    ref_id: 'ISSUE-005',
    type: 'issue',
    title: 'Remove Elasticsearch dependency',
    status: 'closed',
    owner: 'Arjun',
    date: '2026-03-12',
    references: ['MEETING-002'],
    content: 'Removal of Elasticsearch is recorded. Search will use Postgres full-text search.',
  },
  {
    ref_id: 'COMMIT-005',
    type: 'commit',
    title: 'Delete Elasticsearch indexing module',
    owner: 'Arjun',
    date: '2026-03-19',
    references: ['PR-005'],
    content: 'Removes the Elasticsearch client and index jobs.',
  },
  {
    ref_id: 'PR-005',
    type: 'pull_request',
    title: 'Remove Elasticsearch client and index jobs',
    status: 'merged',
    owner: 'Arjun',
    date: '2026-03-20',
    references: ['ISSUE-005'],
    content: 'Merged. Removes Elasticsearch from the codebase.',
  },
  {
    ref_id: 'ISSUE-009',
    type: 'issue',
    title: 'Stripe webhook handling',
    status: 'open',
    owner: 'Kavya',
    date: '2026-04-02',
    content: 'Handle Stripe payment webhooks. Idempotency handling is still to be decided.',
  },
  {
    ref_id: 'PR-008',
    type: 'pull_request',
    title: 'Stripe webhook handler (work in progress)',
    status: 'draft',
    owner: 'Kavya',
    date: '2026-04-09',
    references: ['ISSUE-009'],
    content: 'Adds the webhook endpoint and updates payment validation logic.',
  },
  {
    ref_id: 'TASK-009',
    type: 'task',
    title: 'Finish webhook retries',
    status: 'blocked',
    owner: 'Kavya',
    date: '2026-04-10',
    blocked_by: ['TASK-010'],
    references: ['ISSUE-009'],
    content: 'Retry handling for failed webhook deliveries.',
  },
  {
    ref_id: 'TASK-010',
    type: 'task',
    title: 'Provision webhook signing secret',
    status: 'open',
    owner: 'Rohan',
    date: '2026-04-08',
    content: 'Create and store the signing secret for the Stripe webhook.',
  },
  {
    ref_id: 'ISSUE-007',
    type: 'issue',
    title: 'Order confirmation emails',
    status: 'open',
    owner: 'Rohan',
    date: '2026-03-25',
    references: ['TASK-007'],
    content: 'Send confirmation emails after checkout.',
  },
  {
    ref_id: 'TASK-007',
    type: 'task',
    title: 'Order confirmation emails',
    status: 'in_progress',
    owner: 'Kavya',
    date: '2026-03-26',
    references: ['ISSUE-007'],
    content: 'Implement the confirmation email template and sending.',
  },
]
