import { useEffect, useRef } from 'react'
import type { CSSProperties } from 'react'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { cn } from '@/lib/utils'

const GLYPHS = '.:+/{}<>#01'

export type GlyphIntensity = 'low' | 'medium'

export interface GlyphFieldProps {
  /** Drift density. "low" is ~8% opacity slow drift. */
  intensity?: GlyphIntensity
  /** CSS color used for the drifting glyphs. Defaults to the primary token. */
  color?: string
  /** Edge fade direction. */
  mask?: 'top' | 'bottom' | 'left' | 'right' | 'radial' | 'none'
  className?: string
}

const INTENSITY_CONFIG: Record<
  GlyphIntensity,
  { glyphCountDivisor: number; minGlyphs: number; maxGlyphs: number; speed: number; alpha: number }
> = {
  low: { glyphCountDivisor: 22000, minGlyphs: 12, maxGlyphs: 40, speed: 0.09, alpha: 0.08 },
  medium: { glyphCountDivisor: 14000, minGlyphs: 24, maxGlyphs: 90, speed: 0.18, alpha: 0.16 },
}

function maskStyle(mask: GlyphFieldProps['mask']): CSSProperties {
  switch (mask) {
    case 'top':
      return { maskImage: 'linear-gradient(to bottom, transparent, black 18%, black 82%, transparent)' }
    case 'bottom':
      return { maskImage: 'linear-gradient(to top, transparent, black 18%, black 82%, transparent)' }
    case 'left':
      return { maskImage: 'linear-gradient(to right, transparent, black 18%, black 82%, transparent)' }
    case 'right':
      return { maskImage: 'linear-gradient(to left, transparent, black 18%, black 82%, transparent)' }
    case 'radial':
      return { maskImage: 'radial-gradient(ellipse at center, black 40%, transparent 78%)' }
    case 'none':
    default:
      return { maskImage: 'linear-gradient(to bottom, transparent, black 12%, black 88%, transparent)' }
  }
}

/**
 * Ambient drifting monospace glyphs. Pauses when the tab is hidden or the
 * element leaves the viewport, caps devicePixelRatio at 2, cleans up on
 * unmount, and renders nothing under prefers-reduced-motion.
 */
export function GlyphField({
  intensity = 'low',
  color,
  mask = 'radial',
  className,
}: GlyphFieldProps) {
  const reducedMotion = usePrefersReducedMotion()
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (reducedMotion) return

    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext('2d')
    if (!context) return

    const config = INTENSITY_CONFIG[intensity]
    const resolvedColor = color ?? (getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() || '#a090b8')

    let width = 0
    let height = 0
    let glyphs: { x: number; y: number; vx: number; vy: number; char: string; size: number; alpha: number }[] = []
    let frame = 0
    let lastTime = 0
    let visible = !document.hidden
    let inView = true

    const seed = () => {
      const area = Math.max(1, width * height)
      const count = Math.max(config.minGlyphs, Math.min(config.maxGlyphs, Math.round(area / config.glyphCountDivisor)))
      glyphs = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * config.speed,
        vy: (Math.random() - 0.5) * config.speed,
        char: GLYPHS[Math.floor(Math.random() * GLYPHS.length)],
        size: 10 + Math.random() * 4,
        alpha: config.alpha * (0.6 + Math.random() * 0.8),
      }))
    }

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      width = Math.max(1, rect.width)
      height = Math.max(1, rect.height)
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      seed()
    }

    const wrap = (g: { x: number; y: number }) => {
      if (g.x < -12) g.x = width + 12
      if (g.x > width + 12) g.x = -12
      if (g.y < -12) g.y = height + 12
      if (g.y > height + 12) g.y = -12
    }

    const withAlpha = (hex: string, alpha: number) => {
      const value = hex.replace('#', '')
      if (value.length !== 6) return hex
      const r = parseInt(value.slice(0, 2), 16)
      const g = parseInt(value.slice(2, 4), 16)
      const b = parseInt(value.slice(4, 6), 16)
      return `rgba(${r}, ${g}, ${b}, ${alpha})`
    }

    const draw = (time: number) => {
      frame = 0
      if (!visible || !inView) return
      const delta = Math.min(40, time - lastTime || 16)
      const step = delta / 16.67
      lastTime = time
      context.clearRect(0, 0, width, height)
      context.font = `12px "JetBrains Mono", ui-monospace, monospace`
      context.textBaseline = 'middle'
      for (const g of glyphs) {
        g.x += g.vx * step
        g.y += g.vy * step
        wrap(g)
        context.fillStyle = withAlpha(resolvedColor, g.alpha)
        context.fillText(g.char, g.x, g.y)
      }
      frame = requestAnimationFrame(draw)
    }

    const onVisibilityChange = () => {
      visible = !document.hidden
      if (visible && inView && frame === 0) {
        lastTime = performance.now()
        frame = requestAnimationFrame(draw)
      } else if ((!visible || !inView) && frame !== 0) {
        cancelAnimationFrame(frame)
        frame = 0
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? true
        if (inView && visible && frame === 0) {
          lastTime = performance.now()
          frame = requestAnimationFrame(draw)
        } else if (!inView && frame !== 0) {
          cancelAnimationFrame(frame)
          frame = 0
        }
      },
      { threshold: 0.05 },
    )

    const resizeObserver = new ResizeObserver(resize)

    observer.observe(canvas)
    resizeObserver.observe(canvas)
    resize()

    document.addEventListener('visibilitychange', onVisibilityChange)

    if (visible && inView) {
      lastTime = performance.now()
      frame = requestAnimationFrame(draw)
    }

    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      resizeObserver.disconnect()
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [reducedMotion, intensity, color, mask])

  if (reducedMotion) return null

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={cn('pointer-events-none absolute inset-0 h-full w-full', className)}
      style={maskStyle(mask)}
    />
  )
}

export default GlyphField