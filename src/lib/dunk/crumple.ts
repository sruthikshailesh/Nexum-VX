import { mulberry32 } from './random'
import { DUNK_SCENE } from './types'

export interface CrumpleVertex {
  x: number
  y: number
  z: number
}

export interface CrumpleCell {
  /** Vertex indices, clockwise. */
  corners: [number, number, number, number]
  shade: number
}

export interface CrumpleMesh {
  vertices: CrumpleVertex[]
  cells: CrumpleCell[]
  radius: number
}

export const CRUMPLE_COLS = 8
export const CRUMPLE_ROWS = 6
const CARD_W = 208
const CARD_H = 132

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value))
}

/**
 * Procedural mesh at a point in the crumple. `progress` 0 is the flat card,
 * 1 is the crumpled paper ball. Deterministic for a seed; always finite.
 */
export function crumpleMesh(seed: number, progress: number): CrumpleMesh {
  const t = clamp(progress)
  const eased = t * t * (3 - 2 * t)
  const rng = mulberry32(seed || 1)
  const radius = DUNK_SCENE.ballR
  const vertices: CrumpleVertex[] = []

  for (let row = 0; row < CRUMPLE_ROWS; row += 1) {
    for (let col = 0; col < CRUMPLE_COLS; col += 1) {
      const u = col / (CRUMPLE_COLS - 1)
      const v = row / (CRUMPLE_ROWS - 1)
      const flatX = (u - 0.5) * CARD_W
      const flatY = (v - 0.5) * CARD_H
      const theta = u * Math.PI * 2
      const phi = (v - 0.5) * Math.PI
      const sphereX = Math.cos(theta) * Math.cos(phi) * radius
      const sphereY = Math.sin(phi) * radius
      const sphereZ = Math.sin(theta) * Math.cos(phi) * radius
      const noise = rng() - 0.5
      const wobble = 1 + eased * noise * 0.18

      vertices.push({
        x: flatX * (1 - eased) + sphereX * wobble * eased,
        y: flatY * (1 - eased) + sphereY * wobble * eased,
        z: sphereZ * eased,
      })
    }
  }

  const cells: CrumpleCell[] = []

  for (let row = 0; row < CRUMPLE_ROWS - 1; row += 1) {
    for (let col = 0; col < CRUMPLE_COLS - 1; col += 1) {
      const a = row * CRUMPLE_COLS + col
      const b = a + 1
      const c = a + CRUMPLE_COLS + 1
      const d = a + CRUMPLE_COLS
      const shade = 0.55 + 0.45 * (vertices[b].z - vertices[d].z) / (radius || 1)
      cells.push({
        corners: [a, b, c, d],
        shade: Number.isFinite(shade) ? Math.min(1.25, Math.max(0.35, shade)) : 0.7,
      })
    }
  }

  return { vertices, cells, radius }
}

/** ease-in compression with a tiny overshoot and settle. */
export function crumpleEase(t: number): number {
  const x = clamp(t)

  if (x < 0.82) {
    const p = x / 0.82
    return p * p * 0.94
  }

  const p = (x - 0.82) / 0.18
  // Settles at exactly 1, with a tiny overshoot just before the end.
  return 0.94 + 0.06 * p + 0.02 * Math.sin(p * Math.PI)
}
