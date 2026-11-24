import { paceFor } from './pacing'
import { planShot } from './plan'
import type { ShotPlan } from './types'

export interface DunkItem {
  id: string
  fileName: string
  recordCount: number
}

export interface DunkImportResult {
  created: number
  updated: number
}

export interface DunkUpdate {
  status: 'importing' | 'imported' | 'error'
  error?: string | null
  result?: DunkImportResult | null
}

export interface DunkProgress {
  imported: number
  total: number
  records: number
}

export interface DunkResultEntry {
  id: string
  fileName: string
  ok: boolean
  created: number
  updated: number
  error: string | null
}

export interface DunkHooks {
  importOne: (item: DunkItem) => Promise<DunkImportResult>
  update: (item: DunkItem, patch: DunkUpdate) => void
  announce: (message: string) => void
  /** Called at the start of the crumple, when the real import also starts. */
  onCrumple: (item: DunkItem, crumpleMs: number) => void
  /** Resolves when the renderer has finished replaying the shot and settle. */
  playShot: (plan: ShotPlan, item: DunkItem) => Promise<void>
  progress: (state: DunkProgress) => void
  wait: (ms: number) => Promise<void>
  isSkipped: () => boolean
  isCancelled: () => boolean
  importTimeoutMs?: number
  /** Reduced motion replaces shots with a short fade of each file. */
  reducedMotion?: boolean
}

export interface DunkSummary {
  imported: number
  created: number
  updated: number
  failed: number
  cancelled: boolean
  skipped: boolean
  animationStopped: boolean
  results: DunkResultEntry[]
  /** Files the animation never imported; the caller finishes them plainly. */
  remaining: DunkItem[]
}

export const IMPORT_TIMEOUT_MS = 20000

type ImportOutcome =
  | { kind: 'ok'; result: DunkImportResult }
  | { kind: 'failed'; message: string }
  | { kind: 'timeout' }

function timeout(ms: number): Promise<ImportOutcome> {
  return new Promise((resolve) => {
    setTimeout(() => resolve({ kind: 'timeout' }), ms)
  })
}

async function settleImport(
  item: DunkItem,
  hooks: DunkHooks,
  timeoutMs: number,
): Promise<ImportOutcome> {
  let pending: Promise<DunkImportResult>

  try {
    // Start the real import immediately, exactly once for this file.
    pending = Promise.resolve(hooks.importOne(item))
  } catch (error) {
    return {
      kind: 'failed',
      message: error instanceof Error ? error.message : 'Import failed',
    }
  }

  const settled: Promise<ImportOutcome> = pending.then(
    (result): ImportOutcome => ({ kind: 'ok', result }),
    (error: unknown): ImportOutcome => ({
      kind: 'failed',
      message: error instanceof Error ? error.message : 'Import failed',
    }),
  )

  return Promise.race([settled, timeout(timeoutMs)])
}

/**
 * Runs the whole Dunk batch. The import function is the caller's real import
 * path, so records are identical to a plain import; animation failures only
 * ever fall back to the plain path.
 */
export async function runDunkBatch(
  jobs: DunkItem[],
  hooks: DunkHooks,
  initialFailed = 0,
): Promise<DunkSummary> {
  const pace = paceFor(jobs.length)
  const timeoutMs = hooks.importTimeoutMs ?? IMPORT_TIMEOUT_MS
  const results: DunkResultEntry[] = []
  const completed = new Set<string>()
  let imported = 0
  let created = 0
  let updated = 0
  let failed = initialFailed
  let animationStopped = false

  hooks.progress({ imported: 0, total: jobs.length, records: 0 })

  try {
    for (let index = 0; index < jobs.length; index += 1) {
      if (hooks.isCancelled() || hooks.isSkipped()) {
        break
      }

      const item = jobs[index]
      hooks.onCrumple(item, pace.crumpleMs)
      hooks.update(item, { status: 'importing', error: null })
      hooks.announce(`Importing ${item.fileName}, file ${index + 1} of ${jobs.length}.`)

      const outcome = await settleImport(item, hooks, timeoutMs)

      if (outcome.kind === 'ok') {
        imported += 1
        created += outcome.result.created
        updated += outcome.result.updated
        completed.add(item.id)
        results.push({
          id: item.id,
          fileName: item.fileName,
          ok: true,
          created: outcome.result.created,
          updated: outcome.result.updated,
          error: null,
        })
        hooks.update(item, { status: 'imported', result: outcome.result, error: null })
        hooks.announce(
          `Imported ${item.fileName}: ${outcome.result.created + outcome.result.updated} records`,
        )
      } else {
        const message =
          outcome.kind === 'timeout'
            ? 'Import timed out after 20 seconds.'
            : outcome.message
        failed += 1
        completed.add(item.id)
        results.push({
          id: item.id,
          fileName: item.fileName,
          ok: false,
          created: 0,
          updated: 0,
          error: message,
        })
        hooks.update(item, { status: 'error', error: message })
        hooks.announce(`${item.fileName} could not be imported: ${message}`)
      }

      // Skip and cancel stop before animating this file's shot; the import
      // itself has already completed, so records are untouched.
      if (hooks.isSkipped() || hooks.isCancelled()) {
        break
      }

      if (hooks.reducedMotion) {
        await hooks.wait(260)
        hooks.progress({ imported, total: jobs.length, records: created + updated })
        continue
      }

      const plan = planShot({
        fileName: item.fileName,
        index,
        success: outcome.kind === 'ok',
        firstOfBatch: index === 0,
      })

      try {
        await hooks.playShot(plan, item)
      } catch (error) {
        console.error('[dunk] replay failed', error)
        animationStopped = true
        break
      }

      hooks.progress({ imported, total: jobs.length, records: created + updated })

      if (!pace.quick) {
        await hooks.wait(150)
      }
    }
  } catch (error) {
    console.error('[dunk] animation stopped', error)
    animationStopped = true
  }

  const cancelled = hooks.isCancelled()
  const skipped = hooks.isSkipped()
  const remaining = jobs.filter((item) => !completed.has(item.id))

  return {
    imported,
    created,
    updated,
    failed,
    cancelled,
    skipped,
    animationStopped,
    results,
    remaining,
  }
}
