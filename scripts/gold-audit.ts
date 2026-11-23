/**
 * Gold audit: lists every use of the gold tokens by file and fails when gold
 * is used for a primary action (primary buttons, primary controls).
 *
 * Run with: node --experimental-strip-types scripts/gold-audit.ts
 *
 * Gold is reserved for attention objects: the active nav indicator, attention
 * counts, "Needs review", "Out of date", stale banners, the selected-row marker,
 * the "now" pulse and the wordmark accent. See docs/DESIGN.md.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const srcRoot = join(root, 'src')

const GOLD = /(?:text|bg|border|ring|from|to|shadow|fill|stroke)-gold\b|--gold\b|bg-accent\b|text-accent\b|border-accent\b|shadow-glow-gold/g

// A gold class on the same line as a primary fill is a gold primary action.
const PRIMARY_FILL = /(?:^|['"\s])(?:bg-primary|hover:bg-primary-hover|bg-primary-hover)\b/

interface Hit {
  file: string
  line: number
  text: string
}

function walk(dir: string): string[] {
  const files: string[] = []
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) files.push(...walk(path))
    else if (/\.(tsx|ts)$/.test(entry)) files.push(path)
  }
  return files
}

const hits: Hit[] = []

for (const file of walk(srcRoot)) {
  const lines = readFileSync(file, 'utf8').split('\n')
  lines.forEach((text, index) => {
    if (GOLD.test(text)) {
      hits.push({ file: relative(root, file), line: index + 1, text: text.trim() })
    }
  })
}

const byFile = new Map<string, Hit[]>()
for (const hit of hits) {
  const list = byFile.get(hit.file) ?? []
  list.push(hit)
  byFile.set(hit.file, list)
}

console.log(`Gold usage audit — ${hits.length} reference(s) in ${byFile.size} file(s)\n`)

for (const [file, list] of [...byFile.entries()].sort()) {
  console.log(`${file} (${list.length})`)
  for (const hit of list) console.log(`  ${hit.line}: ${hit.text.slice(0, 150)}`)
}

const violations = hits.filter((hit) => GOLD.test(hit.text) && PRIMARY_FILL.test(hit.text))

if (violations.length > 0) {
  console.error(`\n${violations.length} gold reference(s) on a primary action:`)
  for (const hit of violations) console.error(`  ${hit.file}:${hit.line}  ${hit.text}`)
  process.exit(1)
}

console.log('\nNo gold is used for a primary action.')