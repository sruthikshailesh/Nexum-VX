import { AmbientField } from '@/components/brand/AmbientField'

/**
 * The hero glyph band behind a page header. Exactly one canvas per page: pages
 * that use this skip the EmptyState canvas (see EmptyState). The aurora is the
 * cheap CSS fallback layered underneath.
 */
export function HeroBand({ threads }: { threads: boolean }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-0 h-[200px] overflow-hidden"
    >
      <div className="aurora absolute inset-0 opacity-70" />
      <AmbientField variant="hero" mask="bottom" threads={threads} />
    </div>
  )
}

/** Very sparse fixed layer, only on the Overview in the Rich setting. */
export function AmbientLayer() {
  return (
    <div aria-hidden className="ambient-fixed">
      <AmbientField variant="ambient" mask="none" />
    </div>
  )
}
