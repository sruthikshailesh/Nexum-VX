export interface WheelZoomInput {
  /** Ctrl is held (also reported for a pinch gesture on a trackpad). */
  ctrlKey: boolean
  /** Command is held. */
  metaKey: boolean
  /** The map itself has keyboard focus. */
  focused: boolean
  /** The user enabled interaction mode by clicking the map. */
  interactionMode: boolean
}

/**
 * The map only consumes a wheel gesture when the user clearly asked to zoom.
 * Every other wheel event must stay available to the page, so it scrolls.
 */
export function shouldZoomOnWheel(input: WheelZoomInput): boolean {
  return input.ctrlKey || input.metaKey || input.focused || input.interactionMode
}

export const MAP_WHEEL_HINT = 'Hold Ctrl or Cmd and scroll to zoom'
