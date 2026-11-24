import { useEffect, useState, type CSSProperties } from 'react'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { SPARKLE_EVENT } from '@/lib/sparkle'

const PARTICLES = Array.from({ length: 12 }, (_, index) => {
  const angle = (index / 12) * Math.PI * 2
  const distance = 28 + (index % 3) * 14
  return {
    id: index,
    x: `${Math.cos(angle) * distance}px`,
    y: `${Math.sin(angle) * distance}px`,
    size: index % 3 === 0 ? 4 : 3,
  }
})

/** Twelve gold particles for 600ms. Ignores the request under reduced motion. */
export function SparkleBurst() {
  const reducedMotion = usePrefersReducedMotion()
  const [burst, setBurst] = useState(0)

  useEffect(() => {
    if (reducedMotion) return
    const onSparkle = () => setBurst((count) => count + 1)
    window.addEventListener(SPARKLE_EVENT, onSparkle)
    return () => window.removeEventListener(SPARKLE_EVENT, onSparkle)
  }, [reducedMotion])

  useEffect(() => {
    if (!burst) return
    const timer = window.setTimeout(() => setBurst(0), 680)
    return () => window.clearTimeout(timer)
  }, [burst])

  if (!burst || reducedMotion) return null

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-x-0 top-24 z-toast flex justify-center"
    >
      <div className="relative h-0 w-0">
        {PARTICLES.map((particle) => (
          <span
            key={`${burst}-${particle.id}`}
            className="absolute animate-sparkle-out rounded-full bg-gold-bright"
            style={
              {
                width: particle.size,
                height: particle.size,
                '--spark-x': particle.x,
                '--spark-y': particle.y,
              } as CSSProperties
            }
          />
        ))}
      </div>
    </div>
  )
}
