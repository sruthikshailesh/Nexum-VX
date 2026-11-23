import { useEffect, useRef } from 'react'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { cn } from '@/lib/utils'

const GLYPHS = '.:+/{}<>#01'
const LINK_DISTANCE = 130
const POINTER_RADIUS = 190
const GOLD_INTERVAL = 2600

interface Glyph {
  x: number
  y: number
  vx: number
  vy: number
  char: string
  size: number
  alpha: number
}

interface Node {
  x: number
  y: number
  vx: number
  vy: number
}

function readToken(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

function withAlpha(hex: string, alpha: number): string {
  const value = hex.replace('#', '')

  if (value.length !== 6) {
    return hex
  }

  const red = Number.parseInt(value.slice(0, 2), 16)
  const green = Number.parseInt(value.slice(2, 4), 16)
  const blue = Number.parseInt(value.slice(4, 6), 16)

  return `rgba(${red}, ${green}, ${blue}, ${alpha})`
}

const FONT_FAMILY = '"JetBrains Mono", ui-monospace, monospace'

/**
 * Drifting monospace glyphs with a dusty-purple knowledge graph and a moving
 * gold "context found" node. Everything pauses when the tab is hidden, the
 * device pixel ratio is capped, and reduced motion gets a static gradient.
 */
export function KnowledgeField({ className }: { className?: string }) {
  const reducedMotion = usePrefersReducedMotion()
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (reducedMotion) {
      return
    }

    const canvas = canvasRef.current

    if (!canvas) {
      return
    }

    const context = canvas.getContext('2d')

    if (!context) {
      return
    }

    const primary = readToken('--primary') || 'currentColor'
    const accent = readToken('--primary') || 'currentColor'
    const muted = readToken('--text-muted') || 'currentColor'

    let width = 0
    let height = 0
    let glyphs: Glyph[] = []
    let nodes: Node[] = []
    let frame = 0
    let lastTime = 0
    let goldIndex = -1
    let nextGoldAt = 0
    let visible = !document.hidden

    const pointer = { x: 0, y: 0, active: false }

    const seed = () => {
      const area = Math.max(1, width * height)
      const glyphCount = Math.max(24, Math.min(90, Math.round(area / 14000)))
      const nodeCount = width < 700 ? 16 : 40

      glyphs = Array.from({ length: glyphCount }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.18,
        vy: (Math.random() - 0.5) * 0.18,
        char: GLYPHS[Math.floor(Math.random() * GLYPHS.length)],
        size: 10 + Math.random() * 4,
        alpha: 0.1 + Math.random() * 0.18,
      }))

      nodes = Array.from({ length: nodeCount }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.24,
        vy: (Math.random() - 0.5) * 0.24,
      }))

      goldIndex = -1
      nextGoldAt = 0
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

    const wrap = (node: { x: number; y: number }) => {
      if (node.x < -12) node.x = width + 12
      if (node.x > width + 12) node.x = -12
      if (node.y < -12) node.y = height + 12
      if (node.y > height + 12) node.y = -12
    }

    const draw = (time: number) => {
      frame = 0

      if (!visible) {
        return
      }

      const delta = Math.min(40, time - lastTime || 16)
      const step = delta / 16.67
      lastTime = time
      context.clearRect(0, 0, width, height)

      context.lineWidth = 1

      for (let first = 0; first < nodes.length; first += 1) {
        for (let second = first + 1; second < nodes.length; second += 1) {
          const dx = nodes[first].x - nodes[second].x
          const dy = nodes[first].y - nodes[second].y
          const distance = Math.hypot(dx, dy)

          if (distance > LINK_DISTANCE) {
            continue
          }

          context.strokeStyle = withAlpha(primary, (1 - distance / LINK_DISTANCE) * 0.18)
          context.beginPath()
          context.moveTo(nodes[first].x, nodes[first].y)
          context.lineTo(nodes[second].x, nodes[second].y)
          context.stroke()
        }
      }

      for (const glyph of glyphs) {
        if (pointer.active) {
          const dx = pointer.x - glyph.x
          const dy = pointer.y - glyph.y
          const distance = Math.hypot(dx, dy)

          if (distance > 1 && distance < POINTER_RADIUS) {
            glyph.vx += (dx / distance) * 0.012 * step
            glyph.vy += (dy / distance) * 0.012 * step
          }
        }

        glyph.vx *= 0.994
        glyph.vy *= 0.994
        glyph.x += glyph.vx * step
        glyph.y += glyph.vy * step
        wrap(glyph)

        context.font = `${glyph.size}px ${FONT_FAMILY}`
        context.fillStyle = withAlpha(muted, glyph.alpha)
        context.textBaseline = 'middle'
        context.fillText(glyph.char, glyph.x, glyph.y)
      }

      for (const node of nodes) {
        if (pointer.active) {
          const dx = pointer.x - node.x
          const dy = pointer.y - node.y
          const distance = Math.hypot(dx, dy)

          if (distance > 1 && distance < POINTER_RADIUS) {
            node.vx += (dx / distance) * 0.02 * step
            node.vy += (dy / distance) * 0.02 * step
          }
        }

        node.vx *= 0.992
        node.vy *= 0.992
        node.x += node.vx * step
        node.y += node.vy * step
        wrap(node)

        context.beginPath()
        context.arc(node.x, node.y, 1.8, 0, Math.PI * 2)
        context.fillStyle = withAlpha(primary, 0.6)
        context.fill()
      }

      if (time >= nextGoldAt) {
        goldIndex = (goldIndex + 1) % nodes.length
        nextGoldAt = time + GOLD_INTERVAL
      }

      const gold = nodes[goldIndex]

      if (gold) {
        const pulse = 0.5 + 0.5 * Math.sin(time / 420)

        context.beginPath()
        context.arc(gold.x, gold.y, 9 + pulse * 7, 0, Math.PI * 2)
        context.strokeStyle = withAlpha(accent, 0.18 + pulse * 0.22)
        context.stroke()

        context.beginPath()
        context.arc(gold.x, gold.y, 2.4 + pulse * 0.8, 0, Math.PI * 2)
        context.fillStyle = withAlpha(accent, 0.85)
        context.fill()
      }

      frame = requestAnimationFrame(draw)
    }

    const onVisibilityChange = () => {
      visible = !document.hidden

      if (visible && frame === 0) {
        lastTime = performance.now()
        frame = requestAnimationFrame(draw)
      } else if (!visible && frame !== 0) {
        cancelAnimationFrame(frame)
        frame = 0
      }
    }

    const onPointerMove = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      const x = event.clientX - rect.left
      const y = event.clientY - rect.top

      pointer.x = x
      pointer.y = y
      pointer.active = x >= 0 && y >= 0 && x <= width && y <= height
    }

    const onPointerLeave = () => {
      pointer.active = false
    }

    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    resize()

    document.addEventListener('visibilitychange', onVisibilityChange)
    document.addEventListener('pointermove', onPointerMove)
    document.documentElement.addEventListener('pointerleave', onPointerLeave)
    window.addEventListener('blur', onPointerLeave)

    frame = requestAnimationFrame(draw)

    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      document.removeEventListener('visibilitychange', onVisibilityChange)
      document.removeEventListener('pointermove', onPointerMove)
      document.documentElement.removeEventListener('pointerleave', onPointerLeave)
      window.removeEventListener('blur', onPointerLeave)
    }
  }, [reducedMotion])

  if (reducedMotion) {
    return (
      <div
        aria-hidden
        className={cn('absolute inset-0', className)}
        style={{
          backgroundImage:
            'radial-gradient(60% 50% at 20% 15%, var(--primary-soft), transparent 70%), radial-gradient(45% 40% at 85% 80%, var(--gold-soft), transparent 70%)',
        }}
      />
    )
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={cn('absolute inset-0 h-full w-full', className)}
    />
  )
}
