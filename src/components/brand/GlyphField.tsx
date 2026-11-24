import { useEffect, useRef } from 'react'
import type { CSSProperties } from 'react'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { cn } from '@/lib/utils'

const GLYPHS = '.:+/{}<>#01'

export type GlyphIntensity = 'low' | 'medium'
export type GlyphVariant = 'drift' | 'hero' | 'empty' | 'map' | 'ambient'

export interface GlyphFieldProps {
  /** Drift density for the legacy drift variant. */
  intensity?: GlyphIntensity
  variant?: GlyphVariant
  /** Draw a short gold thread between two nodes occasionally (hero). */
  threads?: boolean
  /** CSS color used for the drifting glyphs. Defaults to the primary token. */
  color?: string
  /** Edge fade direction. */
  mask?: 'top' | 'bottom' | 'left' | 'right' | 'radial' | 'none'
  className?: string
}

interface VariantConfig {
  glyphs: number | 'area'
  alpha: number
  speed: number
  nodes: number
  lines: boolean
  fps: number
}

const VARIANT_CONFIG: Record<GlyphVariant, VariantConfig> = {
  drift: { glyphs: 'area', alpha: 0.08, speed: 0.09, nodes: 0, lines: false, fps: 60 },
  hero: { glyphs: 28, alpha: 0.11, speed: 0.05, nodes: 6, lines: true, fps: 30 },
  empty: { glyphs: 16, alpha: 0.09, speed: 0.05, nodes: 0, lines: true, fps: 60 },
  map: { glyphs: 0, alpha: 0.14, speed: 0, nodes: 0, lines: false, fps: 1 },
  ambient: { glyphs: 18, alpha: 0.04, speed: 0.03, nodes: 0, lines: false, fps: 30 },
}

const INTENSITY_CONFIG: Record<GlyphIntensity, { divider: number; min: number; max: number }> = {
  low: { divider: 22000, min: 12, max: 40 },
  medium: { divider: 14000, min: 24, max: 90 },
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  char: string
  size: number
  alpha: number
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

const GOLD_FALLBACK = '#b49a67'
const PRIMARY_FALLBACK = '#a090b8'

function cssToken(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return value || fallback
}

function withAlpha(colour: string, alpha: number): string {
  if (colour.startsWith('rgb(')) {
    return colour.replace('rgb(', 'rgba(').replace(')', `, ${alpha})`)
  }

  const value = colour.replace('#', '')
  if (value.length !== 6) return colour
  const r = parseInt(value.slice(0, 2), 16)
  const g = parseInt(value.slice(2, 4), 16)
  const b = parseInt(value.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

/**
 * Ambient glyph canvases. Four visual variants share one lifecycle: the canvas
 * code is lazy-loaded by AmbientField, devicePixelRatio is capped at 2, hero and
 * ambient run at 30fps, the loop pauses when the tab is hidden or the element
 * leaves the viewport, and a static single frame is drawn under reduced motion
 * or below 768px. Observers and listeners are removed on unmount.
 */
export function GlyphField({
  intensity = 'low',
  variant = 'drift',
  threads = false,
  color,
  mask = 'radial',
  className,
}: GlyphFieldProps) {
  const reducedMotion = usePrefersReducedMotion()
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext('2d')
    if (!context) return

    const config = VARIANT_CONFIG[variant]
    const density = INTENSITY_CONFIG[intensity]
    const glyphColour = color ?? cssToken('--primary', PRIMARY_FALLBACK)
    const gold = cssToken('--gold', GOLD_FALLBACK)
    const goldBright = cssToken('--gold-bright', '#d4b878')

    let width = 0
    let height = 0
    let particles: Particle[] = []
    let frame = 0
    let lastTime = 0
    let lastDraw = 0
    let start = performance.now()
    let visible = !document.hidden
    let inView = true

    const staticFrame = () => reducedMotion || width < 768

    const count = () => {
      if (config.glyphs !== 'area') return config.glyphs
      const area = Math.max(1, width * height)
      return Math.max(
        density.min,
        Math.min(density.max, Math.round(area / density.divider)),
      )
    }

    const seed = () => {
      particles = Array.from({ length: count() }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * config.speed,
        vy: (Math.random() - 0.5) * config.speed,
        char: GLYPHS[Math.floor(Math.random() * GLYPHS.length)],
        size: 10 + Math.random() * 4,
        alpha: config.alpha * (0.6 + Math.random() * 0.8),
      }))
    }

    const drawMap = () => {
      const spacing = Math.max(18, Math.round(Math.min(width, height) / 14))
      context.clearRect(0, 0, width, height)
      for (let x = spacing / 2; x < width; x += spacing) {
        for (let y = spacing / 2; y < height; y += spacing) {
          const goldDot = Math.round(x / spacing) % 5 === 0 && Math.round(y / spacing) % 5 === 0
          context.beginPath()
          context.arc(x, y, goldDot ? 1.6 : 1, 0, Math.PI * 2)
          context.fillStyle = goldDot ? withAlpha(gold, 0.32) : withAlpha(glyphColour, 0.09)
          context.fill()
        }
      }
    }

    const drawFrame = (time: number, animate: boolean) => {
      if (variant === 'map') {
        drawMap()
        return
      }

      context.clearRect(0, 0, width, height)
      context.font = '12px "JetBrains Mono", ui-monospace, monospace'
      context.textBaseline = 'middle'

      const elapsed = animate ? time - start : 0

      // Connecting lines between the sparse hero nodes.
      if (config.lines && particles.length > 1) {
        const nodeCount = Math.min(config.nodes || particles.length, particles.length)
        context.lineWidth = 1
        context.strokeStyle = withAlpha(glyphColour, config.alpha * 0.35)
        for (let i = 0; i < nodeCount; i += 1) {
          const from = particles[i]
          for (let j = i + 1; j < nodeCount; j += 1) {
            const to = particles[j]
            const distance = Math.hypot(from.x - to.x, from.y - to.y)
            if (distance > Math.min(width, height) * 0.55) continue
            context.beginPath()
            context.moveTo(from.x, from.y)
            context.lineTo(to.x, to.y)
            context.stroke()
          }
        }

        // A short gold thread every 6 seconds.
        if (threads && animate && particles.length > 2) {
          const cycle = elapsed % 6000
          if (cycle < 700) {
            const a = particles[0]
            const b = particles[2]
            context.strokeStyle = withAlpha(goldBright, 0.5 * (1 - cycle / 700))
            context.lineWidth = 1
            context.beginPath()
            context.moveTo(a.x, a.y)
            context.lineTo(b.x, b.y)
            context.stroke()
          }
        }
      }

      for (let index = 0; index < particles.length; index += 1) {
        const particle = particles[index]
        context.fillStyle = withAlpha(glyphColour, particle.alpha)
        context.fillText(particle.char, particle.x, particle.y)

        if (variant === 'hero' && index < Math.min(6, particles.length)) {
          const pulse =
            animate ? 0.45 + 0.35 * (0.5 + 0.5 * Math.sin((elapsed / 6000) * Math.PI * 2)) : 0.55
          const isLead = index === 0
          context.beginPath()
          context.arc(
            particle.x,
            particle.y,
            isLead ? 3 + pulse * 1.6 : 1.8,
            0,
            Math.PI * 2,
          )
          context.fillStyle = withAlpha(isLead ? goldBright : gold, pulse * 0.55)
          context.fill()
        }
      }
    }

    const draw = (time: number) => {
      frame = 0
      if (!visible || !inView) return

      const interval = 1000 / config.fps
      if (time - lastDraw < interval) {
        frame = requestAnimationFrame(draw)
        return
      }

      const delta = Math.min(40, time - lastTime || 16)
      const step = delta / 16.67
      lastTime = time
      lastDraw = time

      for (const particle of particles) {
        particle.x += particle.vx * step
        particle.y += particle.vy * step
        if (particle.x < -12) particle.x = width + 12
        if (particle.x > width + 12) particle.x = -12
        if (particle.y < -12) particle.y = height + 12
        if (particle.y > height + 12) particle.y = -12
      }

      drawFrame(time, true)
      frame = requestAnimationFrame(draw)
    }

    const startLoop = () => {
      if (variant === 'map') {
        drawFrame(0, false)
        return
      }

      if (staticFrame() || frame !== 0) {
        if (staticFrame()) drawFrame(0, false)
        return
      }
      lastTime = performance.now()
      lastDraw = 0
      start = performance.now()
      frame = requestAnimationFrame(draw)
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
      if (staticFrame()) {
        if (frame !== 0) cancelAnimationFrame(frame)
        frame = 0
        drawFrame(0, false)
      }
    }

    const onVisibilityChange = () => {
      visible = !document.hidden
      if (visible && inView) startLoop()
      else if (frame !== 0) {
        cancelAnimationFrame(frame)
        frame = 0
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? true
        if (inView && visible) startLoop()
        else if (frame !== 0) {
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

    if (visible && inView) startLoop()

    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      resizeObserver.disconnect()
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [reducedMotion, intensity, variant, threads, color])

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
