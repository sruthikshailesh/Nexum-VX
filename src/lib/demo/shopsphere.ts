import type { RecordType } from '@/types/database'

export interface DemoRecordMetadata {
  related: string[]
  blocked_by: string[]
}

export interface DemoRecord {
  ref_id: string
  type: RecordType
  title: string
  body: string
  status: string
  owner: string
  occurred_at: string
  metadata: DemoRecordMetadata
}

export const DEMO_PROJECT = {
  name: 'ShopSphere (Demo)',
  description: 'Synthetic e-commerce project used to demonstrate NEXUM.',
} as const

export const DEMO_SOURCE_NAME = 'demo-seed'

/**
 * The canonical ShopSphere demo data. Mirrors /sample-data/shopsphere — the test
 * suite asserts that both contain the same ref IDs.
 */
export const SHOPSPHERE_RECORDS: DemoRecord[] = [
  {
    ref_id: 'ARCH-001',
    type: 'document',
    title: 'System Architecture',
    body: 'ShopSphere is a React storefront backed by a Node API. Product data and orders live in Postgres, and Redis caches hot category pages. Elasticsearch is part of the architecture and powers product search. Payments run through Stripe; ARCH-002 describes the checkout flow.',
    status: 'published',
    owner: 'Asha',
    occurred_at: '2026-01-10T09:00:00.000Z',
    metadata: { related: ['ARCH-002'], blocked_by: [] },
  },
  {
    ref_id: 'ARCH-002',
    type: 'document',
    title: 'Payments Overview',
    body: 'Checkout uses Stripe Checkout. The Node API creates a Checkout Session and redirects the browser to Stripe. A webhook endpoint receives Stripe events and confirms payment status before an order is marked paid. The storefront reads order state from the API.',
    status: 'published',
    owner: 'Meera',
    occurred_at: '2026-02-02T09:00:00.000Z',
    metadata: { related: [], blocked_by: [] },
  },
  {
    ref_id: 'MEETING-001',
    type: 'meeting',
    title: 'Sprint planning: search roadmap',
    body: 'Reviewed the search roadmap for the next quarter. Planned work covers relevance for category queries, typo tolerance and a cheaper indexing path. Ravi scopes relevance; Asha investigates hosting cost before the next sprint.',
    status: 'held',
    owner: 'Asha',
    occurred_at: '2026-02-10T09:00:00.000Z',
    metadata: { related: [], blocked_by: [] },
  },
  {
    ref_id: 'MEETING-002',
    type: 'meeting',
    title: 'Search cost review',
    body: 'Reviewed Elasticsearch hosting cost against actual usage. Most queries are simple category lookups and usage has stayed low. Decision: decommission Elasticsearch and move product search to Postgres full-text search. Cleanup is tracked in ISSUE-005.',
    status: 'held',
    owner: 'Asha',
    occurred_at: '2026-03-04T09:00:00.000Z',
    metadata: { related: ['ISSUE-005'], blocked_by: [] },
  },
  {
    ref_id: 'MEETING-003',
    type: 'meeting',
    title: 'Payments sync',
    body: 'Payments sync on the Stripe integration. The webhook handler still needs retries and signature verification before it can ship; progress is tracked in ISSUE-009. Meera to split retries and verification into separate tasks.',
    status: 'held',
    owner: 'Meera',
    occurred_at: '2026-03-20T09:00:00.000Z',
    metadata: { related: ['ISSUE-009'], blocked_by: [] },
  },
  {
    ref_id: 'ISSUE-001',
    type: 'issue',
    title: 'Lazy load product images',
    body: 'Category pages load every product image up front. Add native lazy loading and responsive image sizes so off-screen images are deferred. Delivered in PR-003.',
    status: 'closed',
    owner: 'Ravi',
    occurred_at: '2026-01-20T09:00:00.000Z',
    metadata: { related: ['PR-003'], blocked_by: [] },
  },
  {
    ref_id: 'ISSUE-002',
    type: 'issue',
    title: 'Slow category page',
    body: 'Category page p95 is above three seconds on mobile. Profiling points at image payload and repeated product queries. Image work landed in ISSUE-001; query caching remains open.',
    status: 'open',
    owner: 'Ravi',
    occurred_at: '2026-02-18T09:00:00.000Z',
    metadata: { related: ['ISSUE-001'], blocked_by: [] },
  },
  {
    ref_id: 'ISSUE-005',
    type: 'issue',
    title: 'Remove Elasticsearch',
    body: 'Following MEETING-002, remove Elasticsearch and move product search to Postgres full-text. The Elasticsearch client and index jobs are removed in PR-005. Closed when that code merged.',
    status: 'closed',
    owner: 'Asha',
    occurred_at: '2026-03-10T09:00:00.000Z',
    metadata: { related: ['MEETING-002', 'PR-005'], blocked_by: [] },
  },
  {
    ref_id: 'ISSUE-007',
    type: 'issue',
    title: 'Cart total rounding bug',
    body: 'Cart totals occasionally differ by one cent between the cart drawer and checkout because rounding happens twice. The fix belongs in the shared cart calculation. TASK-007 is picking this up.',
    status: 'open',
    owner: 'Ravi',
    occurred_at: '2026-03-12T09:00:00.000Z',
    metadata: { related: ['TASK-007'], blocked_by: [] },
  },
  {
    ref_id: 'ISSUE-009',
    type: 'issue',
    title: 'Stripe webhook handling',
    body: 'The Stripe webhook endpoint exists but does not handle retries and does not verify signatures. Work in PR-008 is a skeleton and still open. Retry and verification tasks came out of MEETING-003.',
    status: 'open',
    owner: 'Meera',
    occurred_at: '2026-03-18T09:00:00.000Z',
    metadata: { related: ['MEETING-003', 'PR-008'], blocked_by: [] },
  },
  {
    ref_id: 'ISSUE-011',
    type: 'issue',
    title: 'Update footer links',
    body: 'The footer linked to two retired help pages and an old status page. Updated links merged in PR-010.',
    status: 'closed',
    owner: 'Ravi',
    occurred_at: '2026-03-25T09:00:00.000Z',
    metadata: { related: ['PR-010'], blocked_by: [] },
  },
  {
    ref_id: 'TASK-007',
    type: 'task',
    title: 'Fix cart rounding',
    body: 'Centralise rounding in the shared cart calculation and cover multi-item totals with tests. Covers ISSUE-007.',
    status: 'in progress',
    owner: 'Karthik',
    occurred_at: '2026-03-14T10:00:00.000Z',
    metadata: { related: ['ISSUE-007'], blocked_by: [] },
  },
  {
    ref_id: 'TASK-009',
    type: 'task',
    title: 'Webhook retries and idempotency',
    body: 'Add retry handling and idempotency to the Stripe webhook endpoint for ISSUE-009. Blocked until signature verification in TASK-010 lands.',
    status: 'blocked',
    owner: 'Meera',
    occurred_at: '2026-03-22T10:00:00.000Z',
    metadata: { related: ['ISSUE-009'], blocked_by: ['TASK-010'] },
  },
  {
    ref_id: 'TASK-010',
    type: 'task',
    title: 'Webhook signature verification',
    body: 'Verify the Stripe signature header on every webhook request before processing. Blocks TASK-009.',
    status: 'open',
    owner: 'Meera',
    occurred_at: '2026-03-22T09:00:00.000Z',
    metadata: { related: ['TASK-009'], blocked_by: [] },
  },
  {
    ref_id: 'TASK-013',
    type: 'task',
    title: 'Write API docs',
    body: 'Document the public storefront API endpoints and the webhook payload shapes used by ISSUE-009.',
    status: 'done',
    owner: 'Asha',
    occurred_at: '2026-03-27T09:00:00.000Z',
    metadata: { related: ['ISSUE-009'], blocked_by: [] },
  },
  {
    ref_id: 'PR-003',
    type: 'pr',
    title: 'Lazy load images',
    body: 'Adds native lazy loading and responsive image sizes to the product grid. Closes ISSUE-001.',
    status: 'merged',
    owner: 'Ravi',
    occurred_at: '2026-01-16T09:00:00.000Z',
    metadata: { related: ['ISSUE-001'], blocked_by: [] },
  },
  {
    ref_id: 'PR-005',
    type: 'pr',
    title: 'Remove Elasticsearch',
    body: 'Removes the Elasticsearch client from the API and deletes the index jobs. Product search now runs against Postgres full-text. See ISSUE-005.',
    status: 'merged',
    owner: 'Asha',
    occurred_at: '2026-03-11T09:00:00.000Z',
    metadata: { related: ['ISSUE-005', 'COMMIT-005'], blocked_by: [] },
  },
  {
    ref_id: 'PR-008',
    type: 'pr',
    title: 'Stripe webhook handler',
    body: 'WIP: webhook handler skeleton. Also updates payment validation.',
    status: 'open',
    owner: 'Meera',
    occurred_at: '2026-03-21T09:00:00.000Z',
    metadata: { related: ['ISSUE-009', 'COMMIT-008', 'COMMIT-009'], blocked_by: [] },
  },
  {
    ref_id: 'PR-010',
    type: 'pr',
    title: 'Footer links',
    body: 'Points the footer at the current help centre and status page. Closes ISSUE-011.',
    status: 'merged',
    owner: 'Ravi',
    occurred_at: '2026-03-23T09:00:00.000Z',
    metadata: { related: ['ISSUE-011'], blocked_by: [] },
  },
  {
    ref_id: 'COMMIT-003',
    type: 'commit',
    title: 'Add lazy loading to product grid',
    body: 'Commit message: Add lazy loading to product grid. Author: Ravi.',
    status: 'committed',
    owner: 'Ravi',
    occurred_at: '2026-01-18T09:00:00.000Z',
    metadata: { related: ['PR-003'], blocked_by: [] },
  },
  {
    ref_id: 'COMMIT-005',
    type: 'commit',
    title: 'Remove Elasticsearch client and index jobs',
    body: 'Commit message: Remove Elasticsearch client and index jobs. Author: Asha.',
    status: 'committed',
    owner: 'Asha',
    occurred_at: '2026-03-14T09:00:00.000Z',
    metadata: { related: ['PR-005'], blocked_by: [] },
  },
  {
    ref_id: 'COMMIT-008',
    type: 'commit',
    title: 'webhook: add handler skeleton',
    body: 'Commit message: webhook: add handler skeleton. Author: Meera.',
    status: 'committed',
    owner: 'Meera',
    occurred_at: '2026-03-21T10:00:00.000Z',
    metadata: { related: ['PR-008'], blocked_by: [] },
  },
  {
    ref_id: 'COMMIT-009',
    type: 'commit',
    title: 'payments: change validation rules',
    body: 'Commit message: payments: change validation rules. Author: Meera.',
    status: 'committed',
    owner: 'Meera',
    occurred_at: '2026-03-21T11:00:00.000Z',
    metadata: { related: ['PR-008'], blocked_by: [] },
  },
]
