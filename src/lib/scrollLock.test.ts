// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  acquireScrollLock,
  getScrollLockState,
  measureScrollbarWidth,
  resetScrollLocks,
  resetScrollLocksIfOrphaned,
} from '@/lib/scrollLock'
import { popOverlay, pushOverlay } from '@/lib/overlayStack'

function html(): HTMLElement {
  return document.documentElement
}

function body(): HTMLElement {
  return document.body
}

beforeEach(() => {
  resetScrollLocks()
  html().removeAttribute('style')
  body().removeAttribute('style')
})

afterEach(() => {
  resetScrollLocks()
  html().removeAttribute('style')
  body().removeAttribute('style')
})

describe('scroll lock manager', () => {
  it('holds one lock until the last owner releases it', () => {
    const first = acquireScrollLock('modal')
    expect(getScrollLockState().count).toBe(1)
    expect(body().style.overflow).toBe('hidden')
    expect(html().style.overflow).toBe('hidden')

    const second = acquireScrollLock('drawer')
    expect(getScrollLockState().count).toBe(2)
    expect(getScrollLockState().owners).toEqual([expect.stringContaining('modal'), expect.stringContaining('drawer')])

    first.release()
    expect(getScrollLockState().count).toBe(1)
    // Still locked: the drawer is open.
    expect(body().style.overflow).toBe('hidden')

    second.release()
    expect(getScrollLockState().count).toBe(0)
    expect(body().style.overflow).toBe('')
    expect(html().style.overflow).toBe('')
  })

  it('restores the exact values that were present before the first lock', () => {
    html().style.overflow = 'auto'
    html().style.position = 'relative'
    body().style.overflow = 'clip'
    body().style.position = 'static'
    body().style.paddingRight = '7px'

    const lease = acquireScrollLock('modal')
    expect(body().style.overflow).toBe('hidden')

    lease.release()
    expect(html().style.overflow).toBe('auto')
    expect(html().style.position).toBe('relative')
    expect(body().style.overflow).toBe('clip')
    expect(body().style.position).toBe('static')
    expect(body().style.paddingRight).toBe('7px')
  })

  it('ignores duplicate releases and never counts below zero', () => {
    const lease = acquireScrollLock('modal')
    lease.release()
    lease.release()
    lease.release()

    expect(getScrollLockState().count).toBe(0)

    // A stray release for an id that was never taken is a no-op.
    const unknown = acquireScrollLock('drawer')
    unknown.release()
    lease.release()
    expect(getScrollLockState().count).toBe(0)
    expect(body().style.overflow).toBe('')
  })

  it('compensates for the scrollbar width it removes', () => {
    const root = document.documentElement
    const original = Object.getOwnPropertyDescriptor(root, 'clientWidth')

    Object.defineProperty(root, 'clientWidth', {
      configurable: true,
      value: window.innerWidth - 15,
    })

    expect(measureScrollbarWidth()).toBe(15)

    const lease = acquireScrollLock('modal')
    expect(body().style.paddingRight).toBe('15px')

    lease.release()
    expect(body().style.paddingRight).toBe('')

    if (original) {
      Object.defineProperty(root, 'clientWidth', original)
    } else {
      Reflect.deleteProperty(root, 'clientWidth')
    }
  })

  it('reports no compensation when scrollbars overlay the content', () => {
    const root = document.documentElement
    Object.defineProperty(root, 'clientWidth', {
      configurable: true,
      value: window.innerWidth,
    })

    expect(measureScrollbarWidth()).toBe(0)
    const lease = acquireScrollLock('modal')
    expect(body().style.paddingRight).toBe('')
    lease.release()

    Reflect.deleteProperty(root, 'clientWidth')
  })

  it('repairs an orphaned lock after a route change when no overlay is open', () => {
    const lease = acquireScrollLock('modal')
    expect(body().style.overflow).toBe('hidden')

    expect(resetScrollLocksIfOrphaned()).toBe(true)
    expect(getScrollLockState().count).toBe(0)
    expect(body().style.overflow).toBe('')

    // The stale lease must not corrupt the count when it releases later.
    lease.release()
    expect(getScrollLockState().count).toBe(0)
  })

  it('keeps the lock while an overlay is still registered as open', () => {
    const overlay = pushOverlay()
    const lease = acquireScrollLock('modal')

    expect(resetScrollLocksIfOrphaned()).toBe(false)
    expect(body().style.overflow).toBe('hidden')

    popOverlay(overlay)
    lease.release()
    expect(body().style.overflow).toBe('')
  })
})
