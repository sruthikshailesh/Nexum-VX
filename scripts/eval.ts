import { runRules } from '../shared/engine/index.ts'
import { SHOPSPHERE_SEED } from '../src/data/shopsphereSeed.ts'
import { toRecordInsert } from '../src/lib/demo/mapSeed.ts'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const expected = JSON.parse(readFileSync(resolve(root, 'sample-data/shopsphere/expected-findings.json'), 'utf8')) as { fingerprint: string; state: string }[]

const records = SHOPSPHERE_SEED.map((seed) => {
  const row = toRecordInsert(seed, 'project', 'source')
  return {
    ref_id: row.ref_id as string,
    type: row.type as string,
    title: row.title as string,
    body: row.body as string,
    status: row.status as string,
    owner: row.owner as string,
    occurred_at: row.occurred_at as string,
    metadata: row.metadata as Record<string, unknown>,
  }
})

const result = runRules(records as unknown as Parameters<typeof runRules>[0])
const detected = result.findings

const expectedSet = new Set(expected.map((e) => e.fingerprint))
const detectedSet = new Set(detected.map((f) => f.fingerprint))

const missing = expected.filter((e) => !detectedSet.has(e.fingerprint))
const unexpected = detected.filter((f) => !expectedSet.has(f.fingerprint))
const stateMismatches = expected.filter((e) => {
  const d = detected.find((f) => f.fingerprint === e.fingerprint)
  return d && d.state !== e.state
})

console.log('Expected:', expected.length)
console.log('Detected:', detected.length)
console.log('Missing:', missing.length)
console.log('Unexpected:', unexpected.length)
console.log('State mismatches:', stateMismatches.length)
console.log('Detection rate:', `${((expected.length - missing.length) / expected.length * 100).toFixed(1)}%`)
console.log('False positives:', unexpected.length)

if (missing.length || unexpected.length || stateMismatches.length) {
  console.log('\nMISSING:')
  for (const m of missing) console.log(' -', m.fingerprint, m.state)
  console.log('UNEXPECTED:')
  for (const u of unexpected) console.log(' -', u.fingerprint, u.state)
  console.log('STATE MISMATCHES:')
  for (const s of stateMismatches) console.log(' -', s.fingerprint, 'expected', s.state, 'got', detected.find((f) => f.fingerprint === s.fingerprint)?.state)
  process.exit(1)
} else {
  console.log('\nAll expected findings matched.')
}