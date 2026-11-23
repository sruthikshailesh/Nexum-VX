import { useEffect, useRef, useState } from 'react'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'

/**
 * Counts a number up to `value` over `duration` ms whenever the value changes,
 * so late-arriving data animates once instead of re-running on every render.
 * Under reduced motion the final value is returned immediately.
 */
export function useCountUp(value: number, duration = 600): number {
  const reducedMotion = usePrefersReducedMotion()
  const [display, setDisplay] = useState(() => (reducedMotion ? value : 0))
  const fromRef = useRef(reducedMotion ? value : 0)

  useEffect(() => {
    if (reducedMotion) {
      fromRef.current = value
      return
    }

    const from = fromRef.current
    if (from === value) return

    const start = performance.now()
    let raf = 0

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - progress, 3)
      const next = Math.round(from + (value - from) * eased)
      fromRef.current = next
      setDisplay(next)
      if (progress < 1) raf = requestAnimationFrame(tick)
    }

    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, duration, reducedMotion])

  return reducedMotion ? value : display
}
