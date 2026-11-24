import type { Vec2 } from './types'
import { DUNK_SCENE } from './types'

export interface NetParticle {
  x: number
  y: number
  previousX: number
  previousY: number
  pinned: boolean
}

export interface NetConstraint {
  a: number
  b: number
  length: number
}

export interface NetMesh {
  particles: NetParticle[]
  constraints: NetConstraint[]
  columns: number
  rows: number
}

export const NET_COLUMNS = 7
export const NET_ROWS = 5
export const NET_STEP = 1 / 120
export const NET_MAX_SPEED = 900
const GRAVITY = 900
const DAMPING = 0.98
const ITERATIONS = 4
const MAX_DISPLACEMENT = NET_MAX_SPEED * NET_STEP

/** 7x5 verlet mesh pinned along the rim, narrowing to 60% at the bottom. */
export function createNet(): NetMesh {
  const particles: NetParticle[] = []
  const topWidth = DUNK_SCENE.rimR * 2
  const rowGap = 12

  for (let row = 0; row < NET_ROWS; row += 1) {
    const width = topWidth * (1 - (row / (NET_ROWS - 1)) * 0.4)

    for (let col = 0; col < NET_COLUMNS; col += 1) {
      const u = col / (NET_COLUMNS - 1)
      const x = DUNK_SCENE.rimX - width / 2 + u * width
      const y = DUNK_SCENE.rimY + row * rowGap
      particles.push({ x, y, previousX: x, previousY: y, pinned: row === 0 })
    }
  }

  const constraints: NetConstraint[] = []
  const index = (row: number, col: number) => row * NET_COLUMNS + col

  const add = (a: number, b: number) => {
    const pa = particles[a]
    const pb = particles[b]
    constraints.push({ a, b, length: Math.hypot(pa.x - pb.x, pa.y - pb.y) })
  }

  for (let row = 0; row < NET_ROWS; row += 1) {
    for (let col = 0; col < NET_COLUMNS; col += 1) {
      if (col < NET_COLUMNS - 1) {
        add(index(row, col), index(row, col + 1))
      }

      if (row < NET_ROWS - 1) {
        add(index(row, col), index(row + 1, col))

        // Shear constraints keep the diamonds from collapsing.
        if (col < NET_COLUMNS - 1) {
          add(index(row, col), index(row + 1, col + 1))
        }

        if (col > 0) {
          add(index(row, col), index(row + 1, col - 1))
        }
      }
    }
  }

  return { particles, constraints, columns: NET_COLUMNS, rows: NET_ROWS }
}

export function cloneNet(net: NetMesh): NetMesh {
  return {
    particles: net.particles.map((particle) => ({ ...particle })),
    constraints: net.constraints.map((constraint) => ({ ...constraint })),
    columns: net.columns,
    rows: net.rows,
  }
}

/**
 * One fixed 1/120s verlet step. `ball` (optional) pushes particles out of the
 * ball radius so the net bulges and swings; the ball path is never affected.
 */
export function stepNet(net: NetMesh, ball?: Vec2 & { radius?: number }): void {
  const dt2 = NET_STEP * NET_STEP

  for (const particle of net.particles) {
    if (particle.pinned) {
      continue
    }

    const vx = (particle.x - particle.previousX) * DAMPING
    const vy = (particle.y - particle.previousY) * DAMPING
    const nextX = particle.x + Math.min(MAX_DISPLACEMENT, Math.max(-MAX_DISPLACEMENT, vx))
    const nextY = particle.y + Math.min(MAX_DISPLACEMENT, Math.max(-MAX_DISPLACEMENT, vy)) + GRAVITY * dt2
    particle.previousX = particle.x
    particle.previousY = particle.y
    particle.x = nextX
    particle.y = nextY
  }

  for (let iteration = 0; iteration < ITERATIONS; iteration += 1) {
    for (const constraint of net.constraints) {
      const a = net.particles[constraint.a]
      const b = net.particles[constraint.b]
      const dx = b.x - a.x
      const dy = b.y - a.y
      const distance = Math.hypot(dx, dy) || 0.0001
      const difference = (distance - constraint.length) / distance
      const offsetX = dx * difference * 0.5
      const offsetY = dy * difference * 0.5

      if (!a.pinned) {
        a.x += offsetX
        a.y += offsetY
      }

      if (!b.pinned) {
        b.x -= offsetX
        b.y -= offsetY
      }
    }

    if (ball) {
      const radius = ball.radius ?? DUNK_SCENE.ballR
      const combined = radius + 2

      for (const particle of net.particles) {
        if (particle.pinned) {
          continue
        }

        const dx = particle.x - ball.x
        const dy = particle.y - ball.y
        const distance = Math.hypot(dx, dy)

        if (distance > 0 && distance < combined) {
          const push = (combined - distance) / distance
          particle.x += dx * push
          particle.y += dy * push
        }
      }
    }
  }

  // Hard velocity bound: the mesh may bulge, but it never explodes.
  for (const particle of net.particles) {
    if (particle.pinned) {
      continue
    }

    const dx = particle.x - particle.previousX
    const dy = particle.y - particle.previousY
    const distance = Math.hypot(dx, dy)
    const limit = NET_MAX_SPEED * NET_STEP

    if (distance > limit) {
      particle.x = particle.previousX + (dx / distance) * limit
      particle.y = particle.previousY + (dy / distance) * limit
    }
  }
}

export function netMaxSpeed(net: NetMesh): number {
  let max = 0

  for (const particle of net.particles) {
    if (particle.pinned) {
      continue
    }

    const speed = Math.hypot(particle.x - particle.previousX, particle.y - particle.previousY) / NET_STEP
    max = Math.max(max, speed)
  }

  return max
}

export function netIsFinite(net: NetMesh): boolean {
  return net.particles.every(
    (particle) => Number.isFinite(particle.x) && Number.isFinite(particle.y),
  )
}
