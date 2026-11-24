export interface DunkPace {
  /** Target wall-clock time per file, including the shot. */
  perFileMs: number
  crumpleMs: number
  /** Above 15 files the whole flow is compressed. */
  quick: boolean
}

/** 1-8 files: 3s each; 9-15: 1.6x faster; above 15: a 0.6s quick shot. */
export function paceFor(fileCount: number): DunkPace {
  if (fileCount > 15) {
    return { perFileMs: 600, crumpleMs: 240, quick: true }
  }

  if (fileCount >= 9) {
    return { perFileMs: Math.round(3000 / 1.6), crumpleMs: 700, quick: false }
  }

  return { perFileMs: 3000, crumpleMs: 700, quick: false }
}
