import { describe, expect, it } from 'vitest'
import { buildRecordQueryPlan } from '@/lib/api/records'

describe('buildRecordQueryPlan', () => {
  it('defaults to the first page of 50, newest first', () => {
    expect(buildRecordQueryPlan()).toEqual({
      or: null,
      types: [],
      sourceId: null,
      order: { column: 'occurred_at', ascending: false, nullsFirst: false },
      range: { from: 0, to: 49 },
      page: 0,
      pageSize: 50,
    })
  })

  it('builds a quoted search filter that survives commas and quotes', () => {
    const plan = buildRecordQueryPlan({ search: 'retry, "timeout"' })

    expect(plan.or).toBe(
      'ref_id.ilike."%retry, \\"timeout\\"%",title.ilike."%retry, \\"timeout\\"%"',
    )
  })

  it('keeps a comma inside the search pattern instead of splitting the filter', () => {
    const plan = buildRecordQueryPlan({ search: 'retry, timeout' })
    const filter = plan.or ?? ''

    // Exactly two conditions: ref_id and title, not a third condition from the comma.
    expect(filter.match(/ilike\./g)).toHaveLength(2)
    expect(filter).toContain('"%retry, timeout%"')
  })

  it('applies type and source filters in the plan', () => {
    const plan = buildRecordQueryPlan({
      types: ['issue', 'task'],
      sourceId: 'source-1',
    })

    expect(plan.types).toEqual(['issue', 'task'])
    expect(plan.sourceId).toBe('source-1')
  })

  it('computes the range for later pages', () => {
    expect(buildRecordQueryPlan({ page: 2, pageSize: 50 }).range).toEqual({
      from: 100,
      to: 149,
    })
  })

  it('maps sort options to an order', () => {
    expect(buildRecordQueryPlan({ sort: 'date_asc' }).order).toEqual({
      column: 'occurred_at',
      ascending: true,
      nullsFirst: false,
    })
    expect(buildRecordQueryPlan({ sort: 'ref_id' }).order).toEqual({
      column: 'ref_id',
      ascending: true,
      nullsFirst: false,
    })
    expect(buildRecordQueryPlan({ sort: 'type' }).order).toEqual({
      column: 'type',
      ascending: true,
      nullsFirst: false,
    })
  })

  it('clamps page and page size to safe values', () => {
    const plan = buildRecordQueryPlan({ page: -3, pageSize: 0 })
    expect(plan.page).toBe(0)
    expect(plan.pageSize).toBe(1)
    expect(plan.range).toEqual({ from: 0, to: 0 })
  })
})
