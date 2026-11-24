import { afterEach, describe, expect, it, vi } from 'vitest'
import { DUNK_SCENE, MAX_FLIGHT_STEPS, MAX_FLIGHT_SECONDS } from './types'
import { collideWithCircle, planShot, sampleBallistic, simulateShot, solveLaunch } from './plan'
import { CRUMPLE_COLS, CRUMPLE_ROWS, crumpleEase, crumpleMesh } from './crumple'
import { NET_MAX_SPEED, createNet, netIsFinite, netMaxSpeed, stepNet } from './net'
import { paceFor } from './pacing'
import { runDunkBatch, type DunkHooks, type DunkItem } from './orchestrator'

const P0 = { x: DUNK_SCENE.launchX, y: DUNK_SCENE.launchY }
const TARGET = { x: DUNK_SCENE.rimX, y: DUNK_SCENE.rimY - 9 }

afterEach(() => {
  vi.useRealTimers()
})

describe('ballistics', () => {
  it('reaches the target within 1px when collisions are disabled', () => {
    for (const time of [0.95, 1.05, 1.25]) {
      const velocity = solveLaunch(P0, TARGET, time)
      const end = sampleBallistic(P0, velocity, time)
      expect(Math.abs(end.x - TARGET.x)).toBeLessThan(1)
      expect(Math.abs(end.y - TARGET.y)).toBeLessThan(1)

      const sim = simulateShot(velocity, { noCollisions: true, maxSeconds: time })
      const last = sim.points[sim.points.length - 1]
      expect(Math.abs(last.x - TARGET.x)).toBeLessThan(1)
      expect(Math.abs(last.y - TARGET.y)).toBeLessThan(1)
    }
  })
})

describe('shot planner', () => {
  it(
    'produces valid makes and misses for 300 seeds',
    () => {
      let makes = 0
      let misses = 0
      const outcomes = new Set<string>()

      for (let index = 0; index < 300; index += 1) {
        const success = index % 4 !== 0
        const plan = planShot({ fileName: `file-${index}.md`, index: index % 12, success })
        outcomes.add(plan.outcome)
        const last = plan.points[plan.points.length - 1]

        expect(plan.points.length).toBeGreaterThan(1)
        expect(plan.points.length).toBeLessThanOrEqual(MAX_FLIGHT_STEPS + 1)
        expect(plan.duration).toBeLessThanOrEqual(MAX_FLIGHT_SECONDS)

        for (const point of plan.points) {
          expect(Number.isFinite(point.x)).toBe(true)
          expect(Number.isFinite(point.y)).toBe(true)
          expect(Number.isFinite(point.rotation)).toBe(true)
        }

        const sim = simulateShot(plan.velocity)
        expect(sim.valid).toBe(true)

        if (success) {
          makes += 1
          expect(sim.scored, `seed ${index} should score`).toBe(1)
          expect(last.y).toBeGreaterThanOrEqual(DUNK_SCENE.floorY - DUNK_SCENE.ballR - 1)
        } else {
          misses += 1
          expect(sim.scored, `miss ${index} must not score`).toBe(0)
        }
      }

      expect(makes).toBeGreaterThan(0)
      expect(misses).toBeGreaterThan(0)
      expect([...outcomes].sort()).toEqual(['bank', 'miss', 'rim', 'swish'])
    },
    30000,
  )

  it('always makes the first shot of a batch a swish', () => {
    for (let index = 0; index < 40; index += 1) {
      const plan = planShot({ fileName: `first-${index}.md`, index: 0, success: true })
      expect(plan.outcome).toBe('swish')
      expect(plan.make).toBe(true)
      expect(plan.scored).toBe(true)
    }
  })

  it('is deterministic for the same seed', () => {
    const a = planShot({ fileName: 'same.csv', index: 3, success: true })
    const b = planShot({ fileName: 'same.csv', index: 3, success: true })
    expect(b).toEqual(a)
  })

  it('exercises the fallback path when no perturbation is allowed', () => {
    const make = planShot({ fileName: 'fallback.md', index: 2, success: true, attemptLimit: 0 })
    const miss = planShot({ fileName: 'fallback.md', index: 2, success: false, attemptLimit: 0 })
    expect(make.fallback).toBe(true)
    expect(miss.fallback).toBe(true)
    expect(make.points.every((point) => Number.isFinite(point.x))).toBe(true)
    expect(miss.scored).toBe(false)
  })

  it('never increases speed when colliding with a rim point', () => {
    for (let i = 1; i <= 60; i += 1) {
      const angle = (i / 60) * Math.PI * 2
      const pos = { x: 100 + Math.cos(angle) * 14, y: 100 + Math.sin(angle) * 14 }
      const vel = { x: Math.cos(angle) * -220, y: Math.sin(angle) * -220 }
      const before = Math.hypot(vel.x, vel.y)
      const result = collideWithCircle(pos, vel, { x: 100, y: 100 }, 14.5)
      expect(Math.hypot(result.vel.x, result.vel.y)).toBeLessThanOrEqual(before + 1e-9)
    }
  })
})

describe('crumple mesh', () => {
  it('keeps every vertex finite and near the ball radius', () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      for (let step = 0; step <= 10; step += 1) {
        const mesh = crumpleMesh(seed, step / 10)
        expect(mesh.vertices).toHaveLength(CRUMPLE_COLS * CRUMPLE_ROWS)
        expect(mesh.cells).toHaveLength((CRUMPLE_COLS - 1) * (CRUMPLE_ROWS - 1))
        for (const vertex of mesh.vertices) {
          expect(Number.isFinite(vertex.x)).toBe(true)
          expect(Number.isFinite(vertex.y)).toBe(true)
          expect(Number.isFinite(vertex.z)).toBe(true)
        }
        const final = crumpleMesh(seed, 1)
        for (const vertex of final.vertices) {
          expect(Math.hypot(vertex.x, vertex.y, vertex.z)).toBeLessThanOrEqual(
            DUNK_SCENE.ballR * 1.2,
          )
        }
      }
    }
  })

  it('compresses with a small overshoot and settles at 1', () => {
    expect(crumpleEase(0)).toBe(0)
    expect(crumpleEase(1)).toBeCloseTo(1, 5)
    expect(crumpleEase(0.86)).toBeGreaterThan(0.94)
  })
})

describe('net simulation', () => {
  it('stays finite and bounded while the ball passes through', () => {
    const net = createNet()
    expect(net.particles).toHaveLength(35)
    expect(netMaxSpeed(net)).toBeLessThanOrEqual(NET_MAX_SPEED)

    for (let step = 0; step < 360; step += 1) {
      const ballY = DUNK_SCENE.rimY - 20 + step * 0.45
      stepNet(net, { x: DUNK_SCENE.rimX + Math.sin(step / 9) * 4, y: ballY })
      expect(netIsFinite(net)).toBe(true)
      expect(netMaxSpeed(net)).toBeLessThanOrEqual(NET_MAX_SPEED + 0.001)
    }

    for (let step = 0; step < 360; step += 1) {
      stepNet(net)
    }

    expect(netIsFinite(net)).toBe(true)
    expect(netMaxSpeed(net)).toBeLessThanOrEqual(NET_MAX_SPEED + 0.001)
  })
})

describe('pacing', () => {
  it('speeds up at 9 files and switches to quick mode above 15', () => {
    expect(paceFor(1).perFileMs).toBe(3000)
    expect(paceFor(8).perFileMs).toBe(3000)
    expect(paceFor(9).perFileMs).toBe(1875)
    expect(paceFor(15).perFileMs).toBe(1875)
    expect(paceFor(16)).toMatchObject({ perFileMs: 600, quick: true })
    expect(paceFor(20).quick).toBe(true)
  })
})

function makeItem(index: number): DunkItem {
  return { id: `id-${index}`, fileName: `file-${index}.md`, recordCount: 2 }
}

function makeHooks(overrides: Partial<DunkHooks> = {}): DunkHooks {
  return {
    importOne: async () => ({ created: 1, updated: 1 }),
    update: () => undefined,
    announce: () => undefined,
    onCrumple: () => undefined,
    playShot: async () => undefined,
    progress: () => undefined,
    wait: async () => undefined,
    isSkipped: () => false,
    isCancelled: () => false,
    ...overrides,
  }
}

describe('dunk orchestration', () => {
  it('imports every file exactly once', async () => {
    const calls: string[] = []
    const summary = await runDunkBatch(
      [makeItem(0), makeItem(1), makeItem(2)],
      makeHooks({
        importOne: async (item) => {
          calls.push(item.fileName)
          return { created: 2, updated: 1 }
        },
      }),
    )

    expect(calls).toEqual(['file-0.md', 'file-1.md', 'file-2.md'])
    expect(summary.imported).toBe(3)
    expect(summary.created).toBe(6)
    expect(summary.updated).toBe(3)
    expect(summary.remaining).toEqual([])
  })

  it('keeps going after a failed import and shoots a miss for it', async () => {
    const plans: string[] = []
    const summary = await runDunkBatch(
      [makeItem(0), makeItem(1), makeItem(2)],
      makeHooks({
        importOne: async (item) => {
          if (item.id === 'id-1') {
            throw new Error('bad json')
          }
          return { created: 1, updated: 0 }
        },
        playShot: async (plan) => {
          plans.push(plan.outcome)
        },
      }),
    )

    expect(summary.imported).toBe(2)
    expect(summary.failed).toBe(1)
    expect(plans[0]).toBe('swish')
    expect(plans[1]).toBe('miss')
    expect(plans[2]).toBeDefined()
    expect(summary.results[1].error).toBe('bad json')
    expect(summary.remaining).toEqual([])
  })

  it('waits for a slow import and times out at 20 seconds', async () => {
    vi.useFakeTimers()
    const plays: string[] = []
    const promise = runDunkBatch(
      [makeItem(0)],
      makeHooks({
        importOne: () => new Promise(() => undefined),
        playShot: async (plan) => {
          plays.push(plan.outcome)
        },
      }),
    )

    await vi.advanceTimersByTimeAsync(20001)
    const summary = await promise

    expect(summary.failed).toBe(1)
    expect(summary.results[0].error).toContain('timed out')
    expect(plays).toEqual(['miss'])
    expect(summary.remaining).toEqual([])
  })

  it('skip finishes the rest through the plain path', async () => {
    const calls: string[] = []
    let skipped = false
    const summary = await runDunkBatch(
      [makeItem(0), makeItem(1), makeItem(2)],
      makeHooks({
        importOne: async (item) => {
          calls.push(item.fileName)
          return { created: 1, updated: 0 }
        },
        playShot: async () => {
          skipped = true
        },
        isSkipped: () => skipped,
      }),
    )

    expect(calls).toEqual(['file-0.md'])
    expect(summary.skipped).toBe(true)
    expect(summary.remaining.map((item) => item.fileName)).toEqual(['file-1.md', 'file-2.md'])
  })

  it('cancel stops after the current file', async () => {
    const calls: string[] = []
    let cancelled = false
    const summary = await runDunkBatch(
      [makeItem(0), makeItem(1), makeItem(2)],
      makeHooks({
        importOne: async (item) => {
          calls.push(item.fileName)
          return { created: 1, updated: 0 }
        },
        playShot: async () => {
          cancelled = true
        },
        isCancelled: () => cancelled,
      }),
    )

    expect(calls).toEqual(['file-0.md'])
    expect(summary.cancelled).toBe(true)
    expect(summary.remaining.map((item) => item.fileName)).toEqual(['file-1.md', 'file-2.md'])
  })

  it('falls back to the plain path when the animation throws', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const summary = await runDunkBatch(
      [makeItem(0), makeItem(1), makeItem(2)],
      makeHooks({
        playShot: async () => {
          throw new Error('render exploded')
        },
      }),
    )

    expect(summary.animationStopped).toBe(true)
    expect(summary.imported).toBe(1)
    expect(summary.remaining.map((item) => item.fileName)).toEqual(['file-1.md', 'file-2.md'])
    expect(spy).toHaveBeenCalled()
    spy.mockRestore()
  })

  it('uses the simple path under reduced motion', async () => {
    let shots = 0
    const summary = await runDunkBatch(
      [makeItem(0), makeItem(1)],
      makeHooks({
        reducedMotion: true,
        playShot: async () => {
          shots += 1
        },
      }),
    )

    expect(shots).toBe(0)
    expect(summary.imported).toBe(2)
  })

  it('saves exactly the records the plain import would', async () => {
    const items = [makeItem(0), makeItem(1), makeItem(2)]
    const plain: Array<{ fileName: string; created: number; updated: number }> = []

    for (const item of items) {
      const result = { created: item.recordCount, updated: 0 }
      plain.push({ fileName: item.fileName, ...result })
    }

    const throughDunk: Array<{ fileName: string; created: number; updated: number }> = []
    const summary = await runDunkBatch(
      items,
      makeHooks({
        importOne: async (item) => {
          const result = { created: item.recordCount, updated: 0 }
          throughDunk.push({ fileName: item.fileName, ...result })
          return result
        },
      }),
    )

    expect(throughDunk).toEqual(plain)
    expect(summary.created).toBe(plain.reduce((total, entry) => total + entry.created, 0))
  })
})
