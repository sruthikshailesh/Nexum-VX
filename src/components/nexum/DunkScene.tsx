import { useEffect, useRef } from 'react'
import { crumpleEase, crumpleMesh } from '@/lib/dunk/crumple'
import { createNet, stepNet, NET_STEP } from '@/lib/dunk/net'
import { playDunkSound } from '@/lib/dunk/sound'
import { DUNK_SCENE } from '@/lib/dunk/types'
import type { ShotPlan, TrajectoryPoint } from '@/lib/dunk/types'

export interface DunkCard {
  fileName: string
  recordCount: number
}

export interface DunkSceneProps {
  fileName: string | null
  recordCount: number
  error: string | null
  stack: DunkCard[]
  shot: ShotPlan | null
  waiting: boolean
  crumpleMs: number
  quick: boolean
  reducedMotion: boolean
  onShotComplete: () => void
  onRenderError: (error: unknown) => void
}

type Phase = 'shake' | 'crumple' | 'aim' | 'flight' | 'done'

interface Sparkle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
}

interface Floater {
  text: string
  x: number
  y: number
  life: number
}

interface RestBall {
  x: number
  y: number
  rotation: number
  fade: number
}

interface Runtime {
  phase: Phase
  elapsed: number
  fileName: string | null
  recordCount: number
  error: string | null
  seed: number
  stack: DunkCard[]
  shot: ShotPlan | null
  shotQueued: boolean
  crumpleMs: number
  flightIndex: number
  firedEvents: Set<number>
  shake: number
  sparkles: Sparkle[]
  floaters: Floater[]
  pile: RestBall[]
  net: ReturnType<typeof createNet>
  netAccumulator: number
  netSettling: number
  completed: boolean
}

const { width: W, height: H } = DUNK_SCENE
const FONT = 'system-ui, -apple-system, Segoe UI, sans-serif'
const MONO = 'ui-monospace, SFMono-Regular, Menlo, monospace'

function makeRuntime(): Runtime {
  return {
    phase: 'shake',
    elapsed: 0,
    fileName: null,
    recordCount: 0,
    error: null,
    seed: 1,
    stack: [],
    shot: null,
    shotQueued: false,
    crumpleMs: 700,
    flightIndex: 0,
    firedEvents: new Set<number>(),
    shake: 0,
    sparkles: [],
    floaters: [],
    pile: [],
    net: createNet(),
    netAccumulator: 0,
    netSettling: 0,
    completed: false,
  }
}

function hashSeed(name: string): number {
  let hash = 2166136261

  for (let i = 0; i < name.length; i += 1) {
    hash ^= name.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }

  return hash >>> 0
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  const r = Math.min(radius, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function sampleTrajectory(points: TrajectoryPoint[], time: number): TrajectoryPoint {
  if (time <= 0) {
    return points[0]
  }

  const last = points[points.length - 1]

  if (time >= last.t) {
    return last
  }

  let low = 0
  let high = points.length - 1

  while (high - low > 1) {
    const mid = (low + high) >> 1

    if (points[mid].t <= time) {
      low = mid
    } else {
      high = mid
    }
  }

  const a = points[low]
  const b = points[high]
  const span = b.t - a.t || 1
  const u = (time - a.t) / span

  return {
    t: time,
    x: a.x + (b.x - a.x) * u,
    y: a.y + (b.y - a.y) * u,
    rotation: a.rotation + (b.rotation - a.rotation) * u,
  }
}

function drawBackground(ctx: CanvasRenderingContext2D): void {
  const sky = ctx.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, '#0d0b12')
  sky.addColorStop(0.65, '#141019')
  sky.addColorStop(1, '#0b0910')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, W, H)

  // Soft purple spotlight cone from above the hoop.
  ctx.save()
  const cone = ctx.createLinearGradient(DUNK_SCENE.rimX, 0, DUNK_SCENE.rimX - 60, 300)
  cone.addColorStop(0, 'rgba(139,108,255,0.20)')
  cone.addColorStop(0.55, 'rgba(139,108,255,0.07)')
  cone.addColorStop(1, 'rgba(139,108,255,0)')
  ctx.fillStyle = cone
  ctx.beginPath()
  ctx.moveTo(DUNK_SCENE.rimX - 40, 0)
  ctx.lineTo(DUNK_SCENE.rimX + 40, 0)
  ctx.lineTo(DUNK_SCENE.rimX + 170, H)
  ctx.lineTo(DUNK_SCENE.rimX - 190, H)
  ctx.closePath()
  ctx.fill()

  const glow = ctx.createRadialGradient(DUNK_SCENE.rimX, 20, 0, DUNK_SCENE.rimX, 20, 260)
  glow.addColorStop(0, 'rgba(160,130,255,0.22)')
  glow.addColorStop(1, 'rgba(160,130,255,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)
  ctx.restore()

  // Floor and reflection line.
  const floor = ctx.createLinearGradient(0, DUNK_SCENE.floorY, 0, H)
  floor.addColorStop(0, '#17131d')
  floor.addColorStop(1, '#0a080e')
  ctx.fillStyle = floor
  ctx.fillRect(0, DUNK_SCENE.floorY, W, H - DUNK_SCENE.floorY)
  ctx.strokeStyle = 'rgba(180,154,103,0.18)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(0, DUNK_SCENE.floorY + 0.5)
  ctx.lineTo(W, DUNK_SCENE.floorY + 0.5)
  ctx.stroke()

  // Faint hoop reflection.
  ctx.save()
  ctx.globalAlpha = 0.08
  ctx.translate(0, DUNK_SCENE.floorY)
  ctx.scale(1, -0.45)
  ctx.translate(0, -DUNK_SCENE.floorY)
  ctx.strokeStyle = '#b49a67'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.ellipse(DUNK_SCENE.rimX, DUNK_SCENE.rimY, DUNK_SCENE.rimR, 6, 0, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()

  // Vignette.
  const vignette = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62)
  vignette.addColorStop(0, 'rgba(0,0,0,0)')
  vignette.addColorStop(1, 'rgba(0,0,0,0.55)')
  ctx.fillStyle = vignette
  ctx.fillRect(0, 0, W, H)
}

function drawDesk(ctx: CanvasRenderingContext2D): void {
  const x = 42
  const y = 262

  const top = ctx.createLinearGradient(x, y, x, y + 40)
  top.addColorStop(0, '#241d2e')
  top.addColorStop(1, '#15111b')
  ctx.fillStyle = top
  roundRect(ctx, x, y, 230, 40, 6)
  ctx.fill()
  ctx.strokeStyle = 'rgba(180,154,103,0.20)'
  ctx.lineWidth = 1
  ctx.stroke()

  ctx.fillStyle = 'rgba(255,255,255,0.04)'
  ctx.fillRect(x + 8, y + 4, 214, 2)

  // Launch mark.
  ctx.strokeStyle = 'rgba(180,154,103,0.28)'
  ctx.setLineDash([3, 4])
  ctx.beginPath()
  ctx.ellipse(DUNK_SCENE.launchX, DUNK_SCENE.launchY + 14, 26, 7, 0, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([])
}

function drawCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  card: DunkCard,
  alpha = 1,
  error: string | null = null,
  scale = 1,
): void {
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.translate(x, y)
  ctx.scale(scale, scale)

  ctx.shadowColor = 'rgba(0,0,0,0.5)'
  ctx.shadowBlur = 12
  ctx.shadowOffsetY = 5
  ctx.fillStyle = '#f1ece2'
  roundRect(ctx, 0, 0, width, height, 7)
  ctx.fill()
  ctx.shadowColor = 'transparent'

  ctx.fillStyle = error ? '#7a3427' : '#2a2434'
  roundRect(ctx, 0, 0, 20, height, 7)
  ctx.fill()

  const ext = card.fileName.split('.').pop()?.toUpperCase() ?? 'FILE'
  const badge = ext.length > 4 ? ext.slice(0, 4) : ext
  ctx.fillStyle = error ? '#a34733' : '#6d5ab8'
  roundRect(ctx, 12, 20, 40, 14, 4)
  ctx.fill()
  ctx.fillStyle = '#f7f3ea'
  ctx.font = `600 8px ${MONO}`
  ctx.textAlign = 'center'
  ctx.fillText(badge, 32, 30)

  ctx.fillStyle = '#2c2634'
  ctx.font = `600 9px ${FONT}`
  ctx.textAlign = 'left'
  const name = card.fileName.length > 24 ? `${card.fileName.slice(0, 22)}…` : card.fileName
  ctx.fillText(name, 60, 30)

  ctx.fillStyle = 'rgba(44,38,52,0.55)'
  ctx.fillRect(14, 44, width - 28, 3)
  ctx.fillRect(14, 53, width - 46, 3)
  ctx.fillRect(14, 62, width - 34, 3)

  ctx.fillStyle = '#8a7d96'
  ctx.font = `8px ${MONO}`
  ctx.fillText(`${card.recordCount} ${card.recordCount === 1 ? 'record' : 'records'}`, 14, height - 12)

  if (error) {
    ctx.fillStyle = '#a34733'
    ctx.fillRect(14, height - 27, width - 28, 11)
    ctx.fillStyle = '#f7f3ea'
    ctx.font = `600 6.5px ${FONT}`
    const message = error.length > 34 ? `${error.slice(0, 32)}…` : error
    ctx.fillText(message, 18, height - 19)
  }

  ctx.restore()
}

function drawStack(
  ctx: CanvasRenderingContext2D,
  stack: DunkCard[],
  active: DunkCard | null,
  showActive: boolean,
): void {
  const visible = stack.slice(0, 3)

  for (let i = visible.length - 1; i >= 0; i -= 1) {
    const card = visible[i]
    drawCard(ctx, 54 + i * 11, 208 - i * 13, 168, 52, card, 0.5 + i * 0.12)
  }

  if (showActive && active) {
    drawCard(ctx, 48, 202, 180, 58, active, 1)
  }

  if (stack.length > 3) {
    ctx.fillStyle = 'rgba(244,240,232,0.75)'
    ctx.font = `600 9px ${MONO}`
    ctx.textAlign = 'left'
    ctx.fillText(`+${stack.length - 3} more`, 52, 196)
  }
}

function drawHoop(ctx: CanvasRenderingContext2D, netParticles: ReturnType<typeof createNet>['particles']): void {
  const { rimX, rimY, rimR, backboardX, floorY } = DUNK_SCENE

  // Pole + base.
  ctx.strokeStyle = '#3a3345'
  ctx.lineWidth = 6
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(backboardX + 34, 96)
  ctx.lineTo(backboardX + 34, floorY)
  ctx.stroke()
  ctx.fillStyle = '#2a2433'
  roundRect(ctx, backboardX + 4, floorY - 8, 60, 10, 3)
  ctx.fill()

  // Support arm.
  ctx.strokeStyle = '#463d53'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(backboardX + 30, 118)
  ctx.lineTo(backboardX + 2, 118)
  ctx.stroke()

  // Glass backboard with a thin gold border.
  const boardX = backboardX - 2
  const boardY = 48
  const boardW = 8
  const boardH = 128
  const glass = ctx.createLinearGradient(boardX, boardY, boardX + boardW, boardY + boardH)
  glass.addColorStop(0, 'rgba(226,232,246,0.26)')
  glass.addColorStop(0.5, 'rgba(226,232,246,0.10)')
  glass.addColorStop(1, 'rgba(226,232,246,0.22)')
  ctx.fillStyle = glass
  roundRect(ctx, boardX, boardY, boardW, boardH, 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(212,184,120,0.65)'
  ctx.lineWidth = 1
  ctx.stroke()

  ctx.fillStyle = 'rgba(255,255,255,0.18)'
  ctx.fillRect(boardX + 2, boardY + 14, 1.5, 88)
  ctx.strokeStyle = 'rgba(212,184,120,0.35)'
  ctx.strokeRect(boardX + 1, boardY + boardH - 52, boardW - 2, 34)

  // Rim: back edge, front edge and a gold rim.
  ctx.strokeStyle = 'rgba(212,184,120,0.55)'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.ellipse(rimX, rimY - 3, rimR, 5, 0, Math.PI, Math.PI * 2)
  ctx.stroke()

  // Net strands, alpha ~0.55.
  ctx.strokeStyle = 'rgba(244,240,232,0.55)'
  ctx.lineWidth = 1
  const columns = 7
  const rows = 5
  const index = (row: number, col: number) => row * columns + col

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < columns; col += 1) {
      const a = netParticles[index(row, col)]
      if (col < columns - 1) {
        const b = netParticles[index(row, col + 1)]
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
        ctx.stroke()
      }
      if (row < rows - 1) {
        const down = netParticles[index(row + 1, col)]
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(down.x, down.y)
        ctx.stroke()
        ctx.beginPath()
        if (col > 0) {
          const diag = netParticles[index(row + 1, col - 1)]
          ctx.moveTo(a.x, a.y)
          ctx.lineTo(diag.x, diag.y)
          ctx.stroke()
          ctx.beginPath()
        }
        if (col < columns - 1) {
          const diag = netParticles[index(row + 1, col + 1)]
          ctx.moveTo(a.x, a.y)
          ctx.lineTo(diag.x, diag.y)
          ctx.stroke()
        }
      }
    }
  }

  // Rim front edge, gold.
  const rim = ctx.createLinearGradient(rimX - rimR, rimY, rimX + rimR, rimY)
  rim.addColorStop(0, '#8f7a4f')
  rim.addColorStop(0.45, '#e6cf9a')
  rim.addColorStop(1, '#b49a67')
  ctx.strokeStyle = rim
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.ellipse(rimX, rimY, rimR, 5.5, 0, 0, Math.PI * 2)
  ctx.stroke()
}

function drawAimArc(ctx: CanvasRenderingContext2D, alpha: number): void {
  if (alpha <= 0) {
    return
  }

  const target = { x: DUNK_SCENE.rimX, y: DUNK_SCENE.rimY - 9 }
  const time = 1.05
  const t = time
  const vx = (target.x - DUNK_SCENE.launchX) / t
  const vy = (target.y - DUNK_SCENE.launchY - 0.5 * DUNK_SCENE.gravity * t * t) / t

  ctx.save()
  ctx.globalAlpha = alpha * 0.4
  ctx.fillStyle = '#d4b878'

  for (let i = 1; i <= 10; i += 1) {
    const time2 = (i / 10) * time
    const x = DUNK_SCENE.launchX + vx * time2
    const y = DUNK_SCENE.launchY + vy * time2 + 0.5 * DUNK_SCENE.gravity * time2 * time2
    ctx.beginPath()
    ctx.arc(x, y, i % 3 === 0 ? 1.6 : 1, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.restore()
}

function drawBall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rotation: number,
  radius: number,
): void {
  const height = Math.max(0, DUNK_SCENE.floorY - y - radius)
  const shadowScale = Math.max(0.35, 1 - height / 420)
  ctx.save()
  ctx.globalAlpha = 0.28 * shadowScale
  ctx.fillStyle = '#000'
  ctx.beginPath()
  ctx.ellipse(x, DUNK_SCENE.floorY - 1, radius * 1.25 * shadowScale, 4.5 * shadowScale, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  const gradient = ctx.createRadialGradient(
    x - radius * 0.35,
    y - radius * 0.4,
    radius * 0.15,
    x,
    y,
    radius * 1.1,
  )
  gradient.addColorStop(0, '#fbf7ea')
  gradient.addColorStop(0.35, '#e8e1cf')
  gradient.addColorStop(0.75, '#bdb4a1')
  gradient.addColorStop(1, '#7d7466')
  ctx.fillStyle = gradient
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.fill()

  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rotation)
  ctx.strokeStyle = 'rgba(139,108,255,0.35)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(-radius * 0.6, -radius * 0.7)
  ctx.lineTo(radius * 0.2, radius * 0.8)
  ctx.moveTo(radius * 0.7, -radius * 0.5)
  ctx.lineTo(-radius * 0.3, radius * 0.6)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(212,184,120,0.55)'
  ctx.beginPath()
  ctx.moveTo(-radius, 0)
  ctx.quadraticCurveTo(0, radius * 0.35, radius, 0)
  ctx.stroke()
  ctx.restore()

  ctx.fillStyle = 'rgba(255,255,255,0.55)'
  ctx.beginPath()
  ctx.arc(x - radius * 0.35, y - radius * 0.4, radius * 0.22, 0, Math.PI * 2)
  ctx.fill()
}

function drawCrumple(
  ctx: CanvasRenderingContext2D,
  runtime: Runtime,
  progress: number,
): void {
  const mesh = crumpleMesh(runtime.seed, crumpleEase(progress))
  const ease = crumpleEase(progress)
  const centerX = 150 + (DUNK_SCENE.launchX - 150) * ease
  const centerY = 230 + (DUNK_SCENE.launchY - 230) * ease
  const textAlpha = Math.max(0, 1 - progress * 2.4)

  if (textAlpha > 0) {
    drawCard(
      ctx,
      centerX - 90,
      centerY - 40,
      180,
      58,
      { fileName: runtime.fileName ?? 'file', recordCount: runtime.recordCount },
      textAlpha,
      null,
      1 - ease * 0.4,
    )
  }

  // The mesh itself already shrinks from card width to ball radius.
  for (const cell of mesh.cells) {
    const corners = cell.corners.map((index) => mesh.vertices[index])
    ctx.beginPath()
    corners.forEach((vertex, cornerIndex) => {
      const x = centerX + vertex.x
      const y = centerY + vertex.y
      if (cornerIndex === 0) {
        ctx.moveTo(x, y)
      } else {
        ctx.lineTo(x, y)
      }
    })
    ctx.closePath()
    const brightness = Math.round(78 * cell.shade + 58)
    ctx.fillStyle = `rgb(${brightness + 18},${brightness + 15},${brightness + 20})`
    ctx.fill()
    ctx.strokeStyle = ease > 0.3 ? 'rgba(139,108,255,0.30)' : 'rgba(200,192,220,0.10)'
    ctx.lineWidth = 0.7
    ctx.stroke()
  }

  if (progress > 0.65) {
    ctx.save()
    ctx.globalAlpha = (progress - 0.65) / 0.35
    ctx.strokeStyle = 'rgba(212,184,120,0.75)'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(centerX - DUNK_SCENE.ballR * 0.8, centerY - 3)
    ctx.quadraticCurveTo(centerX, centerY + 8, centerX + DUNK_SCENE.ballR * 0.7, centerY - 4)
    ctx.stroke()
    ctx.restore()
  }
}

function drawSparkles(ctx: CanvasRenderingContext2D, sparkles: Sparkle[]): void {
  for (const sparkle of sparkles) {
    const alpha = Math.max(0, sparkle.life / sparkle.maxLife)
    ctx.globalAlpha = alpha
    ctx.fillStyle = '#e6cf9a'
    ctx.beginPath()
    ctx.arc(sparkle.x, sparkle.y, 1.8 * alpha + 0.6, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

function drawFloaters(ctx: CanvasRenderingContext2D, floaters: Floater[]): void {
  for (const floater of floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, floater.life))
    ctx.fillStyle = '#e6cf9a'
    ctx.font = `600 12px ${FONT}`
    ctx.textAlign = 'center'
    ctx.fillText(floater.text, floater.x, floater.y)
  }
  ctx.globalAlpha = 1
}

function drawPile(ctx: CanvasRenderingContext2D, pile: RestBall[]): void {
  for (const ball of pile) {
    ctx.globalAlpha = ball.fade
    drawBall(ctx, ball.x, ball.y, ball.rotation, DUNK_SCENE.ballR)
  }
  ctx.globalAlpha = 1
}

export default function DunkScene(props: DunkSceneProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const runtimeRef = useRef<Runtime>(makeRuntime())
  const propsRef = useRef(props)
  const shotResolvedRef = useRef(false)

  useEffect(() => {
    propsRef.current = props
  })

  useEffect(() => {
    const runtime = runtimeRef.current

    if (!props.fileName || props.fileName === runtime.fileName) {
      return
    }

    runtime.phase = 'shake'
    runtime.elapsed = 0
    runtime.fileName = props.fileName
    runtime.recordCount = props.recordCount
    runtime.error = props.error
    runtime.seed = hashSeed(props.fileName)
    runtime.shot = null
    runtime.shotQueued = false
    runtime.crumpleMs = props.crumpleMs
    runtime.flightIndex = 0
    runtime.firedEvents = new Set<number>()
    runtime.completed = false
    shotResolvedRef.current = false
    playDunkSound('crumple')
  }, [props.fileName, props.recordCount, props.error, props.crumpleMs])

  useEffect(() => {
    const runtime = runtimeRef.current

    if (!props.shot) {
      return
    }

    if (runtime.shot !== props.shot) {
      runtime.shot = props.shot
      runtime.shotQueued = true
      runtime.flightIndex = 0
      runtime.firedEvents = new Set<number>()
    }
  }, [props.shot])

  useEffect(() => {
    runtimeRef.current.stack = props.stack
  }, [props.stack])

  useEffect(() => {
    runtimeRef.current.error = props.error
  }, [props.error])

  useEffect(() => {
    const runtime = runtimeRef.current
    runtime.net = createNet()
  }, [props.fileName])

  useEffect(() => {
    const canvas = canvasRef.current

    if (!canvas) {
      return
    }

    const context = canvas.getContext('2d')

    if (!context) {
      return
    }

    const runtime = runtimeRef.current
    let frame = 0
    let last = performance.now()
    let disposed = false
    let cssWidth = 0
    let cssHeight = 0
    let dpr = 1
    let scale = 1
    let offsetX = 0
    let offsetY = 0

    const resize = () => {
      const parent = canvas.parentElement

      if (!parent) {
        return
      }

      cssWidth = Math.max(320, parent.clientWidth)
      cssHeight = Math.max(220, parent.clientHeight || cssWidth * (H / W))
      dpr = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.round(cssWidth * dpr)
      canvas.height = Math.round(cssHeight * dpr)
      scale = Math.min(cssWidth / W, cssHeight / H)
      offsetX = (cssWidth - W * scale) / 2
      offsetY = (cssHeight - H * scale) / 2
    }

    const observer = new ResizeObserver(resize)
    if (canvas.parentElement) {
      observer.observe(canvas.parentElement)
    }
    resize()

    const beginFlight = () => {
      runtime.phase = 'flight'
      runtime.elapsed = 0
      runtime.flightIndex = 0
      runtime.firedEvents = new Set<number>()
      runtime.netAccumulator = 0
      runtime.netSettling = 2
      runtime.shotQueued = false
    }

    const finishShot = () => {
      if (runtime.completed) {
        return
      }

      runtime.completed = true
      runtime.phase = 'done'
      const plan = runtime.shot

      if (plan?.make) {
        for (let i = 0; i < 12; i += 1) {
          const angle = (i / 12) * Math.PI * 2
          runtime.sparkles.push({
            x: DUNK_SCENE.rimX,
            y: DUNK_SCENE.rimY + 18,
            vx: Math.cos(angle) * (40 + (i % 4) * 18),
            vy: Math.sin(angle) * (30 + (i % 3) * 14) - 40,
            life: 0.9,
            maxLife: 0.9,
          })
        }
        runtime.floaters.push({
          text: `+${runtime.recordCount} records`,
          x: DUNK_SCENE.rimX - 10,
          y: DUNK_SCENE.rimY - 26,
          life: 1.2,
        })
        runtime.pile.push({
          x: DUNK_SCENE.rimX - 70 + (runtime.pile.length % 5) * 13,
          y: DUNK_SCENE.floorY - DUNK_SCENE.ballR,
          rotation: (runtime.pile.length * 0.7) % Math.PI,
          fade: 1,
        })
        if (runtime.pile.length > 12) {
          runtime.pile.shift()
        }
        runtime.pile.forEach((ball, index) => {
          ball.fade = Math.min(1, 0.35 + ((index + 1) / runtime.pile.length) * 0.65)
        })
      }

      if (!shotResolvedRef.current) {
        shotResolvedRef.current = true
        propsRef.current.onShotComplete()
      }
    }

    const update = (dt: number) => {
      const runtime = runtimeRef.current
      runtime.elapsed += dt
      const speed = propsRef.current.quick ? 3 : 1
      const replayTime = runtime.elapsed * speed

      // Advance the replayed trajectory and fire its events once.
      if (runtime.phase === 'flight' && runtime.shot) {
        const plan = runtime.shot

        while (runtime.flightIndex < plan.events.length) {
          const event = plan.events[runtime.flightIndex]

          if (event.t > replayTime) {
            break
          }

          if (!runtime.firedEvents.has(runtime.flightIndex)) {
            runtime.firedEvents.add(runtime.flightIndex)

            if (event.type === 'rim') {
              playDunkSound('rim')
              runtime.shake = propsRef.current.reducedMotion ? 0 : 0.12
              runtime.sparkles.push({
                x: DUNK_SCENE.rimX - DUNK_SCENE.rimR,
                y: DUNK_SCENE.rimY,
                vx: -30,
                vy: -50,
                life: 0.4,
                maxLife: 0.4,
              })
            } else if (event.type === 'floor') {
              playDunkSound('bounce')
            } else if (event.type === 'net') {
              playDunkSound('swish')
            }
          }

          runtime.flightIndex += 1
        }

        // Show at most the first 2.4s of a long bounce so pacing stays on plan.
        if (replayTime >= Math.min(plan.duration, 2.4) + 0.2) {
          finishShot()
        }
      }

      if (runtime.phase === 'shake' && runtime.elapsed >= 0.12) {
        runtime.phase = 'crumple'
        runtime.elapsed = 0
      } else if (runtime.phase === 'crumple') {
        const duration = runtime.crumpleMs / 1000

        if (runtime.elapsed >= duration) {
          runtime.phase = 'aim'
          runtime.elapsed = 0
        }
      } else if (runtime.phase === 'aim') {
        const aimBeat = propsRef.current.quick ? 0.12 : 0.35

        if (runtime.elapsed >= aimBeat && runtime.shot) {
          beginFlight()
        }
      }

      runtime.shake = Math.max(0, runtime.shake - dt)

      // Net at a fixed 1/120s step.
      const stepCount = runtime.phase === 'flight' || runtime.netSettling > 0
      if (stepCount) {
        runtime.netAccumulator += dt

        let ball: { x: number; y: number; radius: number } | null = null

        if (runtime.phase === 'flight' && runtime.shot) {
          const point = sampleTrajectory(runtime.shot.points, runtime.elapsed)
          ball = { x: point.x, y: point.y, radius: DUNK_SCENE.ballR }
        }

        while (runtime.netAccumulator >= NET_STEP) {
          stepNet(runtime.net, ball ?? undefined)
          runtime.netAccumulator -= NET_STEP
        }

        if (runtime.phase !== 'flight') {
          runtime.netSettling = Math.max(0, runtime.netSettling - dt)
        }
      }

      for (const sparkle of runtime.sparkles) {
        sparkle.life -= dt
        sparkle.vy += 320 * dt
        sparkle.x += sparkle.vx * dt
        sparkle.y += sparkle.vy * dt
      }
      runtime.sparkles = runtime.sparkles.filter((sparkle) => sparkle.life > 0)

      for (const floater of runtime.floaters) {
        floater.life -= dt * 0.8
        floater.y -= 26 * dt
      }
      runtime.floaters = runtime.floaters.filter((floater) => floater.life > 0)
    }

    const render = () => {
      const runtime = runtimeRef.current
      const shake = runtime.shake > 0 ? Math.sin(runtime.elapsed * 90) * 2 : 0

      context.setTransform(1, 0, 0, 1, 0, 0)
      context.clearRect(0, 0, canvas.width, canvas.height)
      context.setTransform(scale * dpr, 0, 0, scale * dpr, offsetX * dpr + shake * dpr, offsetY * dpr)

      drawBackground(context)
      drawDesk(context)

      const activeCard =
        runtime.fileName === null
          ? null
          : { fileName: runtime.fileName, recordCount: runtime.recordCount }
      const showActive = runtime.phase === 'shake'

      drawStack(context, runtime.stack, activeCard, showActive)

      if (runtime.error && runtime.phase === 'done' && activeCard) {
        drawCard(context, 48, 202, 180, 58, activeCard, 0.9, runtime.error)
      }

      drawHoop(context, runtime.net.particles)

      if (runtime.phase === 'crumple') {
        const duration = runtime.crumpleMs / 1000
        drawCrumple(context, runtime, Math.min(1, runtime.elapsed / duration))
      }

      drawAimArc(
        context,
        runtime.phase === 'aim'
          ? Math.max(0, 1 - runtime.elapsed / (propsRef.current.quick ? 0.12 : 0.35))
          : runtime.phase === 'flight'
            ? Math.max(0, 0.35 - runtime.elapsed)
            : 0,
      )

      if (runtime.phase === 'aim') {
        drawBall(context, DUNK_SCENE.launchX, DUNK_SCENE.launchY, 0, DUNK_SCENE.ballR)
      }

      if (runtime.phase === 'flight' && runtime.shot) {
        const replayTime = runtime.elapsed * (propsRef.current.quick ? 3 : 1)
        const point = sampleTrajectory(runtime.shot.points, replayTime)

        for (let trail = 5; trail >= 1; trail -= 1) {
          const past = sampleTrajectory(runtime.shot.points, Math.max(0, replayTime - trail * 0.02))
          context.globalAlpha = 0.08 * (6 - trail)
          drawBall(context, past.x, past.y, past.rotation, DUNK_SCENE.ballR * 0.75)
        }
        context.globalAlpha = 1
        drawBall(context, point.x, point.y, point.rotation, DUNK_SCENE.ballR)
      }

      if (runtime.phase === 'done' && runtime.shot && !runtime.shot.make) {
        const point = sampleTrajectory(runtime.shot.points, runtime.shot.duration)
        drawBall(context, point.x, point.y, point.rotation, DUNK_SCENE.ballR)
      }

      drawPile(context, runtime.pile)
      drawSparkles(context, runtime.sparkles)
      drawFloaters(context, runtime.floaters)
    }

    const loop = (now: number) => {
      if (disposed) {
        return
      }

      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
      last = now

      try {
        update(dt)
        render()
      } catch (error) {
        console.error('[dunk] render loop stopped', error)
        propsRef.current.onRenderError(error)
        return
      }

      frame = requestAnimationFrame(loop)
    }

    frame = requestAnimationFrame(loop)

    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(frame)
        frame = 0
      } else if (frame === 0) {
        last = performance.now()
        frame = requestAnimationFrame(loop)
      }
    }

    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      disposed = true
      cancelAnimationFrame(frame)
      observer.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  return <canvas ref={canvasRef} aria-hidden className="h-full w-full" />
}
