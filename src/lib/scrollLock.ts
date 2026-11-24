/**
 * The one scroll-lock manager.
 *
 * NEXUM scrolls the document (see docs/DESIGN.md → "Scrolling"), so an open
 * overlay has to stop the viewport from scrolling behind it. Doing that with
 * `document.body.style.overflow = 'hidden'` at each call site is unsafe: every
 * overlay saves its own "previous" value, so two overlapping overlays that
 * close out of order leave the last one restoring `'hidden'` — the page then
 * cannot scroll at all until a reload.
 *
 * This module keeps a single snapshot taken by the first lock and restores it
 * exactly when the last lock is released. Locks are reference counted, every
 * release is idempotent, and the count can never go negative.
 */

import { overlayDepth } from '@/lib/overlayStack'

export interface ScrollLockState {
  /** Number of overlays currently holding the lock. */
  count: number
  /** Human readable labels, one per held lock, in acquisition order. */
  owners: string[]
}

export interface ScrollLockLease {
  id: string
  /** Safe to call more than once; only the first call has an effect. */
  release: () => void
}

interface ElementSnapshot {
  overflow: string
  position: string
  paddingRight: string
}

interface ScrollSnapshot {
  html: ElementSnapshot
  body: ElementSnapshot
  /** Width, in CSS pixels, of the viewport scrollbar that the lock removes. */
  scrollbarGap: number
}

/** Guards against nonsense measurements (jsdom reports a zero-width viewport). */
const MAX_SCROLLBAR_GAP = 100

let owners: string[] = []
let snapshot: ScrollSnapshot | null = null
let counter = 0

function documentElements(): { html: HTMLElement; body: HTMLElement } | null {
  if (typeof document === 'undefined') return null
  const html = document.documentElement
  const body = document.body
  if (!html || !body) return null
  return { html, body }
}

/**
 * The lock targets the element that actually scrolls: in the document scroll
 * model that is the viewport, which both `html` and `body` participate in.
 */
export function resolveScrollTargets(): HTMLElement[] {
  const elements = documentElements()
  if (!elements) return []
  return [elements.html, elements.body]
}

/** Width the scrollbar occupies, 0 when scrollbars overlay the content. */
export function measureScrollbarWidth(): number {
  if (typeof window === 'undefined' || typeof document === 'undefined') return 0
  const root = document.documentElement
  if (!root) return 0
  const gap = window.innerWidth - root.clientWidth
  if (!Number.isFinite(gap) || gap <= 0 || gap > MAX_SCROLLBAR_GAP) return 0
  return Math.round(gap)
}

function capture(): ScrollSnapshot | null {
  const elements = documentElements()
  if (!elements) return null
  const { html, body } = elements
  return {
    html: { overflow: html.style.overflow, position: html.style.position, paddingRight: '' },
    body: {
      overflow: body.style.overflow,
      position: body.style.position,
      paddingRight: body.style.paddingRight,
    },
    scrollbarGap: measureScrollbarWidth(),
  }
}

function applyLock(state: ScrollSnapshot): void {
  const elements = documentElements()
  if (!elements) return
  const { html, body } = elements
  html.style.overflow = 'hidden'
  body.style.overflow = 'hidden'

  // Compensate for the scrollbar the lock removes so nothing shifts sideways.
  if (state.scrollbarGap > 0) {
    const base = Number.parseFloat(window.getComputedStyle(body).paddingRight) || 0
    body.style.paddingRight = `${base + state.scrollbarGap}px`
  }
}

function restoreLock(state: ScrollSnapshot): void {
  const elements = documentElements()
  if (!elements) return
  const { html, body } = elements
  html.style.overflow = state.html.overflow
  html.style.position = state.html.position
  body.style.overflow = state.body.overflow
  body.style.position = state.body.position
  body.style.paddingRight = state.body.paddingRight
}

export function getScrollLockState(): ScrollLockState {
  return { count: owners.length, owners: [...owners] }
}

/**
 * Take a lock. The returned lease releases exactly one lock; releasing it
 * twice, or releasing an unknown id, is a no-op.
 */
export function acquireScrollLock(label = 'overlay'): ScrollLockLease {
  counter += 1
  const id = `${label}#${counter}`

  if (!snapshot) {
    const state = capture()
    if (state) {
      // Apply first: if anything throws, nothing was recorded as held.
      applyLock(state)
      snapshot = state
    }
  }

  owners = [...owners, id]
  let released = false

  return {
    id,
    release: () => {
      if (released) return
      released = true
      releaseScrollLock(id)
    },
  }
}

export function releaseScrollLock(id: string): void {
  const index = owners.indexOf(id)
  if (index === -1) return

  owners = owners.filter((owner) => owner !== id)

  if (owners.length === 0) {
    const state = snapshot
    snapshot = null
    if (state) restoreLock(state)
  }
}

/**
 * Last-resort safety net, used on route changes and error boundaries: when no
 * overlay is registered as open, drop every lock and restore the styles.
 * Returns true when it actually had to repair something.
 */
export function resetScrollLocksIfOrphaned(): boolean {
  if (owners.length === 0) return false
  if (overlayDepth() > 0) return false
  resetScrollLocks()
  return true
}

/** Force the count to zero and restore the captured styles immediately. */
export function resetScrollLocks(): void {
  const state = snapshot
  owners = []
  snapshot = null
  if (state) restoreLock(state)
}
