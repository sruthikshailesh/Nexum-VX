// Guards the single source of truth: shared/engine is copied into
// supabase/functions/_shared/engine so the Edge Function deploys standalone.
// If these copies drift, `npm run sync:engine` was not run (or someone edited
// the generated copy directly).
import { describe, expect, it } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { ENGINE_DEST, ENGINE_SRC, listEngineFiles } from '../../../scripts/sync-engine.mjs'

type Finding = { fingerprint: string; state: string }
type RuleResult = { findings: Finding[]; warnings: string[] }
type EngineModule = { runRules: (records: Record<string, unknown>[]) => RuleResult; RULES_VERSION: string }

const sharedEngine = (await import('../index.ts')) as unknown as EngineModule

async function loadCopiedEngine(): Promise<EngineModule> {
  return (await import(join(ENGINE_DEST, 'index.ts'))) as unknown as EngineModule
}

const record = (over: Record<string, unknown>) => ({
  ref_id: '',
  type: 'document',
  title: '',
  body: null,
  status: null,
  owner: null,
  occurred_at: null,
  metadata: null,
  ...over,
})

const records = [
  record({
    ref_id: 'DOC-001',
    type: 'document',
    title: 'Billing service architecture',
    body: 'The billing service depends on ISSUE-001 for retrying charges.',
    status: 'active',
    owner: 'ada',
  }),
  record({
    ref_id: 'ISSUE-001',
    type: 'issue',
    title: 'Retry charges',
    body: 'Blocked by DOC-001.',
    status: 'closed',
    owner: 'ada',
    metadata: { blocked_by: ['DOC-001'] },
  }),
]

describe('engine copy parity', () => {
  it('has a generated copy of the engine inside the analyze-project function', () => {
    expect(existsSync(join(ENGINE_DEST, 'index.ts')), 'run `npm run sync:engine`').toBe(true)
  })

  it('copies exactly the runtime engine files from shared/engine', () => {
    const source = listEngineFiles(ENGINE_SRC)
    const copy = listEngineFiles(ENGINE_DEST)
    expect(source.length).toBeGreaterThan(0)
    expect(copy).toEqual(source)
    expect(copy.some((f: string) => f.includes('__tests__'))).toBe(false)
  })

  it('matches shared/engine byte for byte', () => {
    const drift = listEngineFiles(ENGINE_SRC)
      .filter(
        (rel: string) =>
          !existsSync(join(ENGINE_DEST, rel)) ||
          readFileSync(join(ENGINE_SRC, rel), 'utf8') !== readFileSync(join(ENGINE_DEST, rel), 'utf8'),
      )
      .map((rel: string) => `supabase/functions/_shared/engine/${rel}`)
    expect(drift, 'generated engine copy is stale — run `npm run sync:engine`').toEqual([])
  })

  it('runs the copied engine identically to the source engine', async () => {
    const copied = await loadCopiedEngine()
    expect(copied.RULES_VERSION).toBe(sharedEngine.RULES_VERSION)
    expect(copied.runRules(records)).toEqual(sharedEngine.runRules(records))
    expect(copied.runRules(records).findings.length).toBeGreaterThan(0)
  })
})
