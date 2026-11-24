/**
 * WCAG contrast audit for the token pairs NEXUM actually uses.
 *
 * Run with: node --experimental-strip-types scripts/contrast-check.ts
 *
 * - normal text needs 4.5:1
 * - large text (>= 18.66px bold / 24px regular) and UI boundaries need 3:1
 *
 * The token values are read from src/styles/tokens.css, so this check always
 * follows the real design tokens. Soft colours are composited over the surface
 * they sit on, exactly as the browser does.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const tokensPath = resolve(here, '../src/styles/tokens.css')

type RGB = { r: number; g: number; b: number; a: number }

function parseColour(value: string): RGB | null {
  const hex = value.trim().match(/^#([0-9a-fA-F]{6})$/)

  if (hex) {
    const n = Number.parseInt(hex[1], 16)
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 }
  }

  const rgb = value.trim().match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/)

  if (rgb) {
    return {
      r: Number.parseFloat(rgb[1]),
      g: Number.parseFloat(rgb[2]),
      b: Number.parseFloat(rgb[3]),
      a: rgb[4] === undefined ? 1 : Number.parseFloat(rgb[4]),
    }
  }

  return null
}

const css = readFileSync(tokensPath, 'utf8')
const tokens = new Map<string, string>()

for (const match of css.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
  tokens.set(match[1], match[2].trim())
}

function token(name: string): RGB {
  const raw = tokens.get(name)
  if (!raw) throw new Error(`Unknown token ${name}`)
  const colour = parseColour(raw)
  if (!colour) throw new Error(`Cannot parse ${name}: ${raw}`)
  return colour
}

function over(fg: RGB, bg: RGB): RGB {
  if (fg.a >= 1) return fg
  return {
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a),
    a: 1,
  }
}

function channel(value: number): number {
  const c = value / 255
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function luminance(colour: RGB): number {
  return 0.2126 * channel(colour.r) + 0.7152 * channel(colour.g) + 0.0722 * channel(colour.b)
}

function ratio(fg: RGB, bg: RGB): number {
  const a = luminance(fg)
  const b = luminance(bg)
  const [light, dark] = a > b ? [a, b] : [b, a]
  return (light + 0.05) / (dark + 0.05)
}

function hex(colour: RGB): string {
  const part = (value: number) =>
    Math.round(Math.min(255, Math.max(0, value))).toString(16).padStart(2, '0')
  return `#${part(colour.r)}${part(colour.g)}${part(colour.b)}`
}

const SURFACES = ['--bg', '--surface', '--surface-2', '--surface-3'] as const

interface Pair {
  label: string
  fg: RGB
  bg: RGB
  min: number
}

const pairs: Pair[] = []

function textOnSurfaces(name: string, min: number, surfaces: readonly string[] = SURFACES): void {
  for (const surface of surfaces) {
    const bg = token(surface)
    pairs.push({
      label: `${name} on ${surface}`,
      fg: over(token(name), bg),
      bg,
      min,
    })
  }
}

function textOnSoft(
  name: string,
  soft: string,
  min = 4.5,
  surfaces: readonly string[] = SURFACES,
): void {
  for (const surface of surfaces) {
    const base = token(surface)
    const bg = over(token(soft), base)
    pairs.push({ label: `${name} on ${soft} over ${surface}`, fg: token(name), bg, min })
  }
}

// --- Primary text -----------------------------------------------------------
textOnSurfaces('--text', 4.5)
textOnSurfaces('--text-muted', 4.5)

// Faint text is only used for eyebrows and meta on the canvas and cards.
// It is never placed on surface-2 or surface-3 (see DESIGN.md).
textOnSurfaces('--text-faint', 4.5, ['--bg', '--surface'])

// --- Interactive colour -----------------------------------------------------
textOnSurfaces('--primary', 4.5, ['--bg', '--surface', '--surface-2'])
textOnSurfaces('--primary', 3, ['--surface-3']) // large/menu labels only

// Primary button: canvas-coloured label on the primary fill.
pairs.push({ label: '--bg on --primary (primary button)', fg: token('--bg'), bg: token('--primary'), min: 4.5 })
pairs.push({ label: '--bg on --primary-hover', fg: token('--bg'), bg: token('--primary-hover'), min: 4.5 })

// Active nav labels, selected tabs and chips sit on the tinted primary fill.
// Fills only appear on the canvas, cards and raised rows, never on surface-3.
textOnSoft('--primary', '--primary-fill', 4.5, ['--bg', '--surface', '--surface-2'])
textOnSoft('--text', '--primary-fill', 4.5, ['--bg', '--surface', '--surface-2'])

// --- Gold (decoration) ------------------------------------------------------
// Gold labels are short eyebrows and markers; they must clear AA on every layer.
textOnSurfaces('--gold', 4.5, SURFACES)
textOnSoft('--gold', '--gold-soft')
textOnSoft('--gold', '--gold-soft', 4.5, ['--surface-3'])

// The brighter glint is a marker/line colour, not body text: 3:1 is enough.
for (const surface of SURFACES) {
  pairs.push({
    label: `--gold-bright marker on ${surface}`,
    fg: token('--gold-bright'),
    bg: token(surface),
    min: 3,
  })
}

// Glyph layers sit behind content at these maximum opacities. Text must still
// clear AA over the brightest possible composite (12% gold, 14% primary).
for (const surface of ['--bg', '--surface'] as const) {
  const base = token(surface)
  pairs.push({
    label: `--text over 12% gold glyph layer on ${surface}`,
    fg: token('--text'),
    bg: over({ ...token('--gold'), a: 0.12 }, base),
    min: 4.5,
  })
  pairs.push({
    label: `--text over 14% primary glyph layer on ${surface}`,
    fg: token('--text'),
    bg: over({ ...token('--primary'), a: 0.14 }, base),
    min: 4.5,
  })
  pairs.push({
    label: `--text-muted over 12% gold glyph layer on ${surface}`,
    fg: token('--text-muted'),
    bg: over({ ...token('--gold'), a: 0.12 }, base),
    min: 4.5,
  })
}

// --- Evidence states --------------------------------------------------------
for (const state of ['--verified', '--partial', '--conflicting', '--unknown'] as const) {
  textOnSurfaces(state, 4.5, ['--surface', '--surface-2'])
}

for (const soft of [
  '--verified-soft',
  '--partial-soft',
  '--conflicting-soft',
  '--unknown-soft',
] as const) {
  const name = soft.replace('-soft', '')
  textOnSoft(name, soft)
}

// --- UI boundaries ----------------------------------------------------------
// Form controls are recessed to the canvas colour, so their border is the only
// boundary and must reach 3:1 against the canvas and against card surfaces.
for (const surface of ['--bg', '--surface', '--surface-2'] as const) {
  pairs.push({
    label: `--border-field on ${surface}`,
    fg: over(token('--border-field'), token(surface)),
    bg: token(surface),
    min: 3,
  })
}

for (const surface of SURFACES) {
  pairs.push({
    label: `--primary focus ring on ${surface}`,
    fg: token('--primary'),
    bg: token(surface),
    min: 3,
  })
}

// Selected-row marker and the active nav indicator must be visible on their surface.
for (const surface of ['--surface', '--surface-2'] as const) {
  pairs.push({ label: `--gold marker on ${surface}`, fg: token('--gold'), bg: token(surface), min: 3 })
}

const failures: string[] = []
const rows: string[] = []

for (const pair of pairs) {
  const value = ratio(pair.fg, pair.bg)
  const ok = value >= pair.min
  if (!ok) failures.push(`${pair.label}: ${value.toFixed(2)}:1 (needs ${pair.min}:1)`)
  rows.push(
    `${ok ? 'PASS' : 'FAIL'}  ${value.toFixed(2).padStart(6)}:1  (min ${pair.min})  ${pair.label}  ${hex(pair.fg)} on ${hex(pair.bg)}`,
  )
}

console.log(`Contrast audit — ${pairs.length} token pairs from src/styles/tokens.css\n`)
console.log(rows.join('\n'))

if (failures.length > 0) {
  console.error(`\n${failures.length} pair(s) below the WCAG minimum:`)
  for (const failure of failures) console.error(`  - ${failure}`)
  process.exit(1)
}

console.log('\nAll text and boundary pairs meet WCAG AA.')