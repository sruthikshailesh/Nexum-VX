import { describe, expect, it } from 'vitest'
import { buildHeatmap, startOfWeek } from '@/lib/overview/heatmap'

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
