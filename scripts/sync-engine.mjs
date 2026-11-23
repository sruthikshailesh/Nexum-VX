// Copies the single source of truth (shared/engine) into the Edge Function
// bundle so `supabase functions deploy analyze-project` is self-contained.
//
// Only runtime TypeScript is copied: no tests, no fixtures. The Edge Function
// imports `../_shared/engine/index.ts`, and Supabase CLI skips underscore
// folders when scanning for functions, so `_shared` is never deployed as its
// own function.
import { cpSync, readdirSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join, resolve } from 'node:path'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
export const ENGINE_SRC = resolve(root, 'shared/engine')
export const ENGINE_DEST = resolve(root, 'supabase/functions/_shared/engine')

const SKIP_DIRS = new Set(['__tests__', 'node_modules'])
const SKIP_FILE = /\.(test|spec)\.tsx?$/

function shouldCopy(src) {
  const parts = src.split(/[\\/]/)
  if (parts.some((p) => SKIP_DIRS.has(p))) return false
  if (SKIP_FILE.test(src)) return false
  return true
}

export function listEngineFiles(dir, base = dir) {
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...listEngineFiles(full, base))
    else if (!SKIP_FILE.test(entry.name)) out.push(full.slice(base.length + 1).split('\\').join('/'))
  }
  return out.sort()
}

export function syncEngine({ quiet = false } = {}) {
  if (!existsSync(ENGINE_SRC)) throw new Error(`Engine source missing: ${ENGINE_SRC}`)
  rmSync(ENGINE_DEST, { recursive: true, force: true })
  cpSync(ENGINE_SRC, ENGINE_DEST, { recursive: true, filter: shouldCopy })
  const files = listEngineFiles(ENGINE_DEST)
  if (!quiet) {
    console.log(`sync:engine — copied ${files.length} files to supabase/functions/_shared/engine`)
    for (const f of files) console.log(`  ${f}`)
  }
  return files
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  syncEngine()
}
