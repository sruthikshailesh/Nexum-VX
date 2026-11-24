/**
 * Gold audit: verifies the UI-7a gold budget.
 *
 * Run with: node --experimental-strip-types scripts/gold-audit.ts
 *
 * Gold is decoration now, capped at roughly 10% of a screen. It is allowed for
 * eyebrows, gradient rules/hairlines, icon tiles, selected rings, tab end-caps,
 * section bullets, focus glows, glints and the existing attention objects.
 * See docs/DESIGN.md.
 *
 * The audit fails when gold is:
 *  - on the same line as a primary button fill (a gold primary action),
 *  - part of a visible label longer than three words,
 *  - used in an error/danger/conflicting context.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const srcRoot = join(root, 'src')

const GOLD =
  /(?:text|bg|border|ring|from|to|shadow|fill|stroke)-gold\b|--gold\b|bg-accent\b|text-accent\b|border-accent\b|shadow-glow-gold/g

// A gold class on the same line as a primary fill is a gold primary action.
const PRIMARY_FILL = /(?:^|['"\s])(?:bg-primary(?![-a-z])|hover:bg-primary-hover|bg-primary-hover)\b/

// Gold must never carry semantic error meaning.
const ERROR_CONTEXT = /\b(?:danger|error|evidence-conflicting|conflicting)\b/

// Visible text directly inside a gold-text element, on one line.
const GOLD_LABEL = /text-gold[^>]*>\s*([^<>{}]+?)\s*</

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

const violations: string[] = []

for (const hit of hits) {
  if (PRIMARY_FILL.test(hit.text)) {
    violations.push(`${hit.file}:${hit.line} gold on a primary action — ${hit.text}`)
  }

  if (GOLD.test(hit.text) && ERROR_CONTEXT.test(hit.text)) {
    violations.push(`${hit.file}:${hit.line} gold in an error/danger context — ${hit.text}`)
  }

  const label = GOLD_LABEL.exec(hit.text)
  if (label) {
    const words = label[1].trim().split(/\s+/).filter(Boolean).length
    if (words > 3) {
      violations.push(
        `${hit.file}:${hit.line} gold label longer than 3 words (${words}) — ${label[1].trim()}`,
      )
    }
  }
}

if (violations.length > 0) {
  console.error(`\n${violations.length} gold budget violation(s):`)
  for (const violation of violations) console.error(`  ${violation}`)
  process.exit(1)
}

console.log('\nGold budget holds: no primary-action gold, no long gold labels, no error gold.')
