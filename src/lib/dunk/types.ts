export interface Vec2 {
  x: number
  y: number
}

export type ShotOutcome = 'swish' | 'rim' | 'bank' | 'miss'

export type TrajectoryEventType = 'rim' | 'backboard' | 'net' | 'floor' | 'rest'

export interface TrajectoryPoint {
  t: number
  x: number
  y: number
  rotation: number
}

export interface TrajectoryEvent {
  t: number
  type: TrajectoryEventType
}

export interface ShotPlan {
  outcome: ShotOutcome
  make: boolean
  seed: number
  points: TrajectoryPoint[]
  events: TrajectoryEvent[]
  scored: boolean
  duration: number
  launch: Vec2
  velocity: Vec2
  /** True when no searched perturbation matched and the exact solution was used. */
  fallback: boolean
}

export interface SceneMetrics {
  width: number
  height: number
  ballR: number
  rimX: number
  rimY: number
  rimR: number
  backboardX: number
  floorY: number
  launchX: number
  launchY: number
  gravity: number
}

/** Logical 960x360 arena. The renderer scales it uniformly. */
export const DUNK_SCENE: SceneMetrics = {
  width: 960,
  height: 360,
  ballR: 12,
  rimX: 820,
  rimY: 150,
  rimR: 23,
  backboardX: 846,
  floorY: 300,
  launchX: 170,
  launchY: 250,
  gravity: 1800,
}

export const FLIGHT_STEP = 1 / 240
export const MAX_FLIGHT_STEPS = 1440
export const MAX_FLIGHT_SECONDS = 6
export const MAX_PLAN_ATTEMPTS = 25
