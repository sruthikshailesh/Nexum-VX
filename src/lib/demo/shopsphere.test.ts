import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { SHOPSPHERE_SEED } from '@/data/shopsphereSeed'
import { findRefs, normaliseRef } from '@/lib/refs'

const REF_ID_PATTERN = /^(ARCH|DOC|MEETING|ISSUE|TASK|PR|COMMIT)-\d+$/
const SAMPLE_DIR = fileURLToPath(new URL('../../../sample-data/shopsphere/', import.meta.url))

describe('ShopSphere demo records', () => {
  it('has 11 records with unique, well-formed ref IDs', () => {
    expect(SHOPSPHERE_SEED).toHaveLength(11)

    const ids = SHOPSPHERE_SEED.map((record) => record.ref_id)
    expect(new Set(ids).size).toBe(ids.length)

    for (const id of ids) {
      expect(id).toMatch(REF_ID_PATTERN)
      expect(normaliseRef(id)).toBe(id)
    }
  })

  it('only references IDs that exist in the dataset', () => {
    const ids = new Set(SHOPSPHERE_SEED.map((record) => record.ref_id))

    for (const record of SHOPSPHERE_SEED) {
      const refs = [...(record.references ?? []), ...(record.blocked_by ?? [])]

      for (const ref of refs) {
        expect(ids.has(ref), `${record.ref_id} references missing ${ref}`).toBe(true)
      }
    }
  })

  it('matches the ref IDs in /sample-data/shopsphere', () => {
    const sampleRefs = new Set<string>()

    for (const file of readdirSync(SAMPLE_DIR)) {
      const contents = readFileSync(join(SAMPLE_DIR, file), 'utf8')

      for (const ref of findRefs(contents)) {
        sampleRefs.add(ref)
      }
    }

    const moduleRefs = new Set(SHOPSPHERE_SEED.map((record) => normaliseRef(record.ref_id)))

    expect([...sampleRefs].sort()).toEqual([...moduleRefs].sort())
  })
})
