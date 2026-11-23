import { describe, expect, it } from 'vitest'
import { buildRecordSearchFilter } from '@/lib/api/search'

describe('buildRecordSearchFilter', () => {
  it('searches both ref id and title', () => {
    expect(buildRecordSearchFilter('login')).toBe(
      'ref_id.ilike."%login%",title.ilike."%login%"',
    )
  })

  it('keeps a comma inside the quoted pattern', () => {
    const filter = buildRecordSearchFilter('retry, timeout')
    expect(filter).toBe('ref_id.ilike."%retry, timeout%",title.ilike."%retry, timeout%"')
    // The query comma stays inside the quotes; exactly two conditions remain.
    expect(filter.match(/ilike\./g)).toHaveLength(2)
    expect(filter.startsWith('ref_id.ilike."%retry, timeout%",title.ilike.')).toBe(true)
  })

  it('escapes double quotes and backslashes', () => {
    expect(buildRecordSearchFilter('a"b')).toBe(
      'ref_id.ilike."%a\\"b%",title.ilike."%a\\"b%"',
    )
    expect(buildRecordSearchFilter('a\\b')).toBe(
      'ref_id.ilike."%a\\\\b%",title.ilike."%a\\\\b%"',
    )
  })
})
