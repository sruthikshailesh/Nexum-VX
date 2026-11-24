import { cyrb53 } from '@shared/engine/hash.ts'

/** Deterministic 32-bit PRNG. Same seed, same sequence, on every platform. */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0

  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

/** Seed from a file name and its position, so each card crumples the same way. */
export function shotSeed(fileName: string, index: number): number {
  return parseInt(cyrb53(`${fileName}:${index}`), 36) >>> 0
}
