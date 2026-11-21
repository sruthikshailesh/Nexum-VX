import { describe, expect, it } from 'vitest'
import { findRefs, normaliseRef, REF_PATTERN, refType } from '@/lib/refs'

describe('REF_PATTERN', () => {
  it('matches every prefix with a dash or underscore', () => {
    expect('PR-005'.match(REF_PATTERN)?.[0]).toBe('PR-005')
    expect('see meeting_2 today'.match(REF_PATTERN)?.[0]).toBe('meeting_2')
    expect('ARCH_12, DOC-3, ISSUE_9, TASK-1, COMMIT-44'.match(REF_PATTERN)).toHaveLength(5)
  })

  it('does not match words that only end in a prefix', () => {
    expect('APR-005 and PRO-12'.match(REF_PATTERN)).toBeNull()
  })
})

describe('normaliseRef', () => {
  it('pads numbers to three digits', () => {
    expect(normaliseRef('pr_5')).toBe('PR-005')
    expect(normaliseRef('meeting-12')).toBe('MEETING-012')
  })

  it('keeps already normalised refs and handles whitespace and case', () => {
    expect(normaliseRef('ARCH-001')).toBe('ARCH-001')
    expect(normaliseRef('  issue_9  ')).toBe('ISSUE-009')
  })

  it('returns unparseable input trimmed', () => {
    expect(normaliseRef('  not-a-ref ')).toBe('not-a-ref')
  })
})

describe('refType', () => {
  it('maps each prefix to a record type', () => {
    expect(refType('ARCH-001')).toBe('document')
    expect(refType('DOC-1')).toBe('document')
    expect(refType('MEETING-2')).toBe('meeting')
    expect(refType('issue_9')).toBe('issue')
    expect(refType('TASK-007')).toBe('task')
    expect(refType('PR-005')).toBe('pr')
    expect(refType('COMMIT-005')).toBe('commit')
  })

  it('returns null for unknown prefixes', () => {
    expect(refType('FOO-1')).toBeNull()
    expect(refType('random text')).toBeNull()
  })
})

describe('findRefs', () => {
  it('finds unique normalised refs in order of first appearance', () => {
    const text = 'See PR-005 and issue_5, then PR-005 again. MEETING-002 too.'

    expect(findRefs(text)).toEqual(['PR-005', 'ISSUE-005', 'MEETING-002'])
  })

  it('returns an empty array when there are no refs', () => {
    expect(findRefs('Nothing to link here.')).toEqual([])
  })
})
