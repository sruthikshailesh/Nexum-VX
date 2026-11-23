import { Suspense, lazy } from 'react'
import type { GlyphFieldProps } from '@/components/brand/GlyphField'

// The canvas code is only fetched when an ambient field actually renders.
const GlyphField = lazy(() =>
  import('@/components/brand/GlyphField').then((module) => ({
    default: module.GlyphField,
  })),
)

/** Ambient background, loaded lazily. Renders nothing under reduced motion. */
export function AmbientField(props: GlyphFieldProps) {
  return (
    <Suspense fallback={null}>
      <GlyphField {...props} />
    </Suspense>
  )
}