import { describe, expect, it } from 'vitest'
import { shouldZoomOnWheel } from '@/lib/map/wheel'

const idle = { ctrlKey: false, metaKey: false, focused: false, interactionMode: false }

describe('map wheel decision', () => {
  it('lets the page scroll for a plain wheel gesture', () => {
    expect(shouldZoomOnWheel(idle)).toBe(false)
  })

  it('zooms while Ctrl is held', () => {
    expect(shouldZoomOnWheel({ ...idle, ctrlKey: true })).toBe(true)
  })

  it('zooms while Command is held', () => {
    expect(shouldZoomOnWheel({ ...idle, metaKey: true })).toBe(true)
  })

  it('zooms when the map has keyboard focus', () => {
    expect(shouldZoomOnWheel({ ...idle, focused: true })).toBe(true)
  })

  it('zooms after the user enabled interaction mode by clicking', () => {
    expect(shouldZoomOnWheel({ ...idle, interactionMode: true })).toBe(true)
  })
})
