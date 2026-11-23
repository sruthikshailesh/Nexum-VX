import type { CSSProperties } from 'react'

/**
 * Per-item delay for `.motion-stagger` lists: 40ms steps, capped at 8.
 * The cap lives in CSS; passing a large index is safe.
 */
export function staggerStyle(index: number): CSSProperties {
  return { '--stagger-index': Math.min(index, 8) } as CSSProperties
}