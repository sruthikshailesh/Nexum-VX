import { describe, expect, it } from 'vitest'
import {
  buildActivityHeatmap,
  buildHeatmap,
  buildMonthlyHeatmap,
  monthLabel,
  startOfWeek,
} from '@/lib/overview/heatmap'

const NOW = new Date('2026-11-24T12:00:00.000Z') // a Tuesday

describe('startOfWeek', () => {
  it('snaps to Monday at UTC midnight', () => {
    expect(startOfWeek(NOW).toISOString()).toBe('2026-11-23T00:00:00.000Z')
    expect(startOfWeek(new Date('2026-11-23T23:59:59.000Z')).toISOString()).toBe(
      '2026-11-23T00:00:00.000Z',
    )
  })
})

describe('buildHeatmap', () => {
  it('returns twelve empty weeks for empty input', () => {
    const heatmap = buildHeatmap([], NOW)
    expect(heatmap.weeks).toHaveLength(12)
    expect(heatmap.total).toBe(0)
    expect(heatmap.undated).toBe(0)
    expect(heatmap.weeks[11].start).toBe('2026-11-23')
    expect(heatmap.weeks[0].start).toBe('2026-09-07')
  })

  it('buckets dates by Monday week boundaries', () => {
    const heatmap = buildHeatmap(
      [
        '2026-11-23T09:00:00.000Z', // Monday of the current week
        '2026-11-22T23:00:00.000Z', // Sunday of the previous week
        '2026-11-16T00:00:00.000Z', // Monday of the previous week
      ],
      NOW,
    )

    expect(heatmap.weeks[11].count).toBe(1)
    expect(heatmap.weeks[10].count).toBe(2)
    expect(heatmap.total).toBe(3)
  })

  it('excludes and counts records without dates', () => {
    const heatmap = buildHeatmap([null, undefined, 'not-a-date', '2026-11-20T00:00:00.000Z'], NOW)

    expect(heatmap.undated).toBe(3)
    expect(heatmap.total).toBe(1)
  })

  it('ignores dates older than the window', () => {
    const heatmap = buildHeatmap(['2025-01-01T00:00:00.000Z'], NOW)
    expect(heatmap.total).toBe(0)
    expect(heatmap.undated).toBe(0)
  })

  it('clamps future dates into the last week', () => {
    const heatmap = buildHeatmap(['2027-01-01T00:00:00.000Z'], NOW)
    expect(heatmap.weeks[11].count).toBe(1)
  })
})

describe('buildMonthlyHeatmap', () => {
  it('buckets the full range by calendar month, including gaps', () => {
    const heatmap = buildMonthlyHeatmap([
      '2026-01-10T00:00:00.000Z',
      '2026-01-20T00:00:00.000Z',
      '2026-04-02T00:00:00.000Z',
    ])

    expect(heatmap.months.map((month) => month.start)).toEqual([
      '2026-01',
      '2026-02',
      '2026-03',
      '2026-04',
    ])
    expect(heatmap.months.map((month) => month.count)).toEqual([2, 0, 0, 1])
    expect(heatmap.total).toBe(3)
    expect(heatmap.undated).toBe(0)
  })

  it('shows only the most recent 18 months when the range is longer', () => {
    const heatmap = buildMonthlyHeatmap(['2024-01-15T00:00:00.000Z', '2026-06-10T00:00:00.000Z'])

    expect(heatmap.months).toHaveLength(18)
    expect(heatmap.months[0].start).toBe('2025-01')
    expect(heatmap.months[17].start).toBe('2026-06')
    expect(heatmap.total).toBe(1)
  })

  it('handles a single dated record', () => {
    const heatmap = buildMonthlyHeatmap(['2026-03-04T09:00:00.000Z'])

    expect(heatmap.months).toEqual([{ start: '2026-03', count: 1 }])
    expect(heatmap.total).toBe(1)
  })

  it('excludes and counts records without dates', () => {
    const heatmap = buildMonthlyHeatmap([null, '', 'not-a-date', '2026-03-04T09:00:00.000Z'])

    expect(heatmap.undated).toBe(3)
    expect(heatmap.total).toBe(1)
  })

  it('returns no months for empty input', () => {
    expect(buildMonthlyHeatmap([])).toEqual({ months: [], undated: 0, total: 0 })
  })

  it('formats month labels deterministically', () => {
    expect(monthLabel('2026-01')).toBe('January 2026')
    expect(monthLabel('2026-12')).toBe('December 2026')
  })
})

describe('buildActivityHeatmap', () => {
  it('uses weeks when the last 12 weeks have data', () => {
    const activity = buildActivityHeatmap(['2026-11-20T00:00:00.000Z'], NOW)

    expect(activity.unit).toBe('week')
    expect(activity.recent).toBe(true)
    expect(activity.weekly.total).toBe(1)
    expect(activity.total).toBe(1)
  })

  it('falls back to months when the recent window is empty', () => {
    const activity = buildActivityHeatmap(
      ['2026-01-10T00:00:00.000Z', '2026-02-02T00:00:00.000Z', '2026-04-02T00:00:00.000Z'],
      NOW,
    )

    expect(activity.unit).toBe('month')
    expect(activity.recent).toBe(false)
    expect(activity.monthly.months.map((month) => month.start)).toEqual([
      '2026-01',
      '2026-02',
      '2026-03',
      '2026-04',
    ])
    expect(activity.total).toBe(3)
  })

  it('returns empty defaults with no dated input', () => {
    const activity = buildActivityHeatmap([null, null], NOW)

    expect(activity.unit).toBe('week')
    expect(activity.weekly.weeks).toHaveLength(12)
    expect(activity.monthly.months).toEqual([])
    expect(activity.total).toBe(0)
    expect(activity.undated).toBe(2)
  })
})
