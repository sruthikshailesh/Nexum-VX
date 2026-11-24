import { DUNK_SCENE, FLIGHT_STEP, MAX_FLIGHT_STEPS, MAX_FLIGHT_SECONDS, MAX_PLAN_ATTEMPTS } from './types'
import type {
  ShotOutcome,
  ShotPlan,
  TrajectoryEvent,
  TrajectoryEventType,
  TrajectoryPoint,
  Vec2,
} from './types'
import { mulberry32, shotSeed } from './random'

const { gravity: G, ballR: BALL_R, rimX: RIM_X, rimY: RIM_Y, rimR: RIM_R, backboardX: BOARD_X, floorY: FLOOR_Y, launchX: P0_X, launchY: P0_Y } = DUNK_SCENE

const RIM_RESTITUTION = 0.55
const RIM_FRICTION = 0.1
const BOARD_RESTITUTION = 0.6
const FLOOR_RESTITUTION = 0.45
const RIM_POINT_R = 2.5
const NET_HEIGHT = 44
const REST_SPEED = 24

/** x(t) = x0 + vx t; y(t) = y0 + vy t + g t^2 / 2 (y grows downward). */
export function sampleBallistic(p0: Vec2, v: Vec2, t: number): Vec2 {
  return {
    x: p0.x + v.x * t,
    y: p0.y + v.y * t + 0.5 * G * t * t,
  }
}

/** Launch velocity that reaches `target` exactly after `flightTime` seconds. */
export function solveLaunch(p0: Vec2, target: Vec2, flightTime: number): Vec2 {
  const t = Math.max(0.3, flightTime)
  return {
    x: (target.x - p0.x) / t,
    y: (target.y - p0.y - 0.5 * G * t * t) / t,
  }
}

export interface CircleCollision {
  pos: Vec2
  vel: Vec2
  hit: boolean
}

/**
 * Push the ball out of a rim end-point and reflect it. Restitution <= 1 and
 * tangential friction <= 1, so the kinetic energy never increases.
 */
export function collideWithCircle(
  pos: Vec2,
  vel: Vec2,
  center: Vec2,
  combinedRadius: number,
  restitution = RIM_RESTITUTION,
  friction = RIM_FRICTION,
): CircleCollision {
  const dx = pos.x - center.x
  const dy = pos.y - center.y
  const distance = Math.hypot(dx, dy)

  if (distance >= combinedRadius || distance === 0) {
    return { pos, vel, hit: false }
  }

  const nx = dx / distance
  const ny = dy / distance
  const corrected = { x: center.x + nx * combinedRadius, y: center.y + ny * combinedRadius }
  const normalSpeed = vel.x * nx + vel.y * ny

  if (normalSpeed >= 0) {
    return { pos: corrected, vel, hit: true }
  }

  const normal = { x: nx * normalSpeed, y: ny * normalSpeed }
  const tangent = { x: vel.x - normal.x, y: vel.y - normal.y }
  const next = {
    x: tangent.x * (1 - friction) - normal.x * restitution,
    y: tangent.y * (1 - friction) - normal.y * restitution,
  }

  return { pos: corrected, vel: next, hit: true }
}

export interface SimulationResult {
  points: TrajectoryPoint[]
  events: TrajectoryEvent[]
  scored: number
  rested: boolean
  valid: boolean
}

interface SimulateOptions {
  /** Stop early once this many seconds have elapsed (tests use short horizons). */
  maxSeconds?: number
  /** Skip rim, backboard, net and floor so the pure parabola can be measured. */
  noCollisions?: boolean
}

/**
 * Offline flight simulation at a fixed 1/240s step. Never runs at render time.
 */
export function simulateShot(velocity: Vec2, options: SimulateOptions = {}): SimulationResult {
  const maxSeconds = options.maxSeconds ?? MAX_FLIGHT_SECONDS
  const maxSteps = Math.min(MAX_FLIGHT_STEPS, Math.round(maxSeconds / FLIGHT_STEP))
  const points: TrajectoryPoint[] = []
  const events: TrajectoryEvent[] = []
  const pos: Vec2 = { x: P0_X, y: P0_Y }
  const vel: Vec2 = { ...velocity }
  let rotation = 0
  let scored = 0
  let rested = false
  let valid = Number.isFinite(velocity.x) && Number.isFinite(velocity.y)
  let lastEvent: TrajectoryEventType | null = null
  let inNet = false

  points.push({ t: 0, x: pos.x, y: pos.y, rotation })

  for (let step = 1; step <= maxSteps && valid; step += 1) {
    const t = step * FLIGHT_STEP
    const prev = { x: pos.x, y: pos.y }

    pos.x += vel.x * FLIGHT_STEP
    pos.y += vel.y * FLIGHT_STEP + 0.5 * G * FLIGHT_STEP * FLIGHT_STEP
    vel.y += G * FLIGHT_STEP
    rotation += (vel.x / BALL_R) * 0.5 * FLIGHT_STEP

    if (!options.noCollisions) {
      const rimLeft = collideWithCircle(pos, vel, { x: RIM_X - RIM_R, y: RIM_Y }, BALL_R + RIM_POINT_R)
      const rimRight = collideWithCircle(rimLeft.pos, rimLeft.vel, { x: RIM_X + RIM_R, y: RIM_Y }, BALL_R + RIM_POINT_R)
      pos.x = rimRight.pos.x
      pos.y = rimRight.pos.y
      vel.x = rimRight.vel.x
      vel.y = rimRight.vel.y

      if (rimLeft.hit || rimRight.hit) {
        if (lastEvent !== 'rim') {
          events.push({ t, type: 'rim' })
          lastEvent = 'rim'
        }
      }

      // Backboard: a vertical segment behind the rim.
      if (
        pos.x + BALL_R > BOARD_X &&
        prev.x + BALL_R <= BOARD_X &&
        pos.y > 40 &&
        pos.y < RIM_Y + 14
      ) {
        pos.x = BOARD_X - BALL_R
        vel.x = -Math.abs(vel.x) * BOARD_RESTITUTION
        if (lastEvent !== 'backboard') {
          events.push({ t, type: 'backboard' })
          lastEvent = 'backboard'
        }
      }

      // Net drag while the ball passes through the mesh.
      const insideNet =
        Math.abs(pos.x - RIM_X) < RIM_R && pos.y > RIM_Y && pos.y < RIM_Y + NET_HEIGHT
      if (insideNet) {
        vel.x *= 0.985
        vel.y *= 0.985
        if (!inNet) {
          events.push({ t, type: 'net' })
          inNet = true
        }
      } else {
        inNet = false
      }

      // Score: the centre crosses the rim line downward inside the rim.
      if (prev.y < RIM_Y && pos.y >= RIM_Y && Math.abs(pos.x - RIM_X) < RIM_R - 0.4 * BALL_R) {
        scored += 1
      }

      // Floor.
      if (pos.y + BALL_R >= FLOOR_Y) {
        pos.y = FLOOR_Y - BALL_R
        if (vel.y > 0) {
          if (Math.abs(vel.y) < 55) {
            vel.y = 0
            vel.x *= 0.9
          } else {
            vel.y = -vel.y * FLOOR_RESTITUTION
            vel.x *= 0.97
            if (lastEvent !== 'floor') {
              events.push({ t, type: 'floor' })
              lastEvent = 'floor'
            }
          }
        }

        if (Math.hypot(vel.x, vel.y) < REST_SPEED) {
          vel.x = 0
          vel.y = 0
          rested = true
          events.push({ t, type: 'rest' })
          points.push({ t, x: pos.x, y: pos.y, rotation })
          break
        }
      }
    }

    if (
      !Number.isFinite(pos.x) ||
      !Number.isFinite(pos.y) ||
      !Number.isFinite(vel.x) ||
      !Number.isFinite(vel.y) ||
      !Number.isFinite(rotation)
    ) {
      valid = false
      break
    }

    points.push({ t, x: pos.x, y: pos.y, rotation })
  }

  return { points, events, scored, rested, valid: valid && points.length > 1 }
}

interface PlanInput {
  fileName: string
  index: number
  success: boolean
  /** The first shot of a batch is always a clean swish. */
  firstOfBatch?: boolean
  /** Lower it to force the fallback path (tests). */
  attemptLimit?: number
}

interface Attempt {
  target: Vec2
  flightTime: number
}

function targetFor(outcome: ShotOutcome, rng: () => number): Attempt {
  // Shorter flights at the rim keep the entry angle around 45-55 degrees.
  const flightTime =
    outcome === 'swish' || outcome === 'rim' ? 0.95 + rng() * 0.15 : 0.95 + rng() * 0.3
  const spread = (rng() - 0.5) * 12

  switch (outcome) {
    case 'swish':
      return { target: { x: RIM_X + spread * 0.2, y: RIM_Y - 9 }, flightTime }
    case 'rim':
      return {
        target: {
          x: RIM_X + (rng() < 0.5 ? -1 : 1) * (RIM_R - BALL_R * 0.75) + spread * 0.2,
          y: RIM_Y - 2,
        },
        flightTime,
      }
    case 'bank':
      // Aim at the board plane so the ball actually reaches it above the rim.
      return { target: { x: BOARD_X, y: RIM_Y - 48 + spread }, flightTime }
    case 'miss':
      // Aim at a rim end-point so the miss clangs off metal, not empty air.
      return {
        target: {
          x: RIM_X + (rng() < 0.5 ? -1 : 1) * RIM_R,
          y: RIM_Y - 1,
        },
        flightTime,
      }
  }
}

function matches(outcome: ShotOutcome, sim: SimulationResult): boolean {
  if (!sim.valid || !sim.rested) {
    return false
  }

  if (outcome === 'miss') {
    return sim.scored === 0
  }

  if (sim.scored !== 1) {
    return false
  }

  const hasRim = sim.events.some((event) => event.type === 'rim')
  const hasBoard = sim.events.some((event) => event.type === 'backboard')

  if (outcome === 'swish') {
    return !hasRim && !hasBoard
  }

  if (outcome === 'rim') {
    return hasRim
  }

  return hasBoard
}

interface BuiltPlan {
  plan: ShotPlan
  sim: SimulationResult
}

function buildPlan(
  outcome: ShotOutcome,
  seed: number,
  attempt: Attempt,
  fallback: boolean,
): BuiltPlan | null {
  const launch: Vec2 = { x: P0_X, y: P0_Y }
  const velocity = solveLaunch(launch, attempt.target, attempt.flightTime)
  const sim = simulateShot(velocity)

  if (!sim.valid || sim.points.length === 0) {
    return null
  }

  return {
    plan: {
      outcome,
      make: outcome !== 'miss',
      seed,
      points: sim.points,
      events: sim.events,
      scored: sim.scored === 1,
      duration: sim.points[sim.points.length - 1].t,
      launch,
      velocity,
      fallback,
    },
    sim,
  }
}

/**
 * Plans the whole shot offline. Tries seeded perturbations until the simulated
 * result matches the requested outcome, then falls back to the exact solution.
 */
export function planShot(input: PlanInput): ShotPlan {
  const seed = shotSeed(input.fileName, input.index)
  const rng = mulberry32(seed)
  let outcome: ShotOutcome

  if (!input.success) {
    outcome = 'miss'
  } else if (input.firstOfBatch ?? input.index === 0) {
    outcome = 'swish'
  } else {
    const roll = rng()

    if (roll < 0.55) {
      outcome = 'swish'
    } else if (roll < 0.85) {
      outcome = 'rim'
    } else {
      outcome = 'bank'
    }
  }

  const limit = Math.max(0, Math.min(MAX_PLAN_ATTEMPTS, input.attemptLimit ?? MAX_PLAN_ATTEMPTS))

  for (let attempt = 0; attempt < limit; attempt += 1) {
    const candidate = targetFor(outcome, rng)
    const built = buildPlan(outcome, seed, candidate, false)

    if (built && matches(outcome, built.sim)) {
      return built.plan
    }
  }

  // Fallback: exact solution, always finite and always shaped like the outcome.
  const launch: Vec2 = { x: P0_X, y: P0_Y }

  if (outcome === 'miss') {
    const miss = buildPlan(
      'miss',
      seed,
      { target: { x: RIM_X + RIM_R + BALL_R + 40, y: RIM_Y - 1 }, flightTime: 1 },
      true,
    )

    if (miss) {
      return miss.plan
    }
  }

  const exact = buildPlan(
    outcome,
    seed,
    { target: { x: RIM_X, y: RIM_Y - 9 }, flightTime: 1 },
    true,
  )

  if (exact) {
    return exact.plan
  }

  // Last resort: a straight line with a valid, finite shape. Should be unreachable.
  return {
    outcome: 'miss',
    make: false,
    seed,
    points: [
      { t: 0, x: launch.x, y: launch.y, rotation: 0 },
      { t: 1, x: RIM_X, y: FLOOR_Y - BALL_R, rotation: 4 },
    ],
    events: [],
    scored: false,
    duration: 1,
    launch,
    velocity: { x: 0, y: 0 },
    fallback: true,
  }
}
