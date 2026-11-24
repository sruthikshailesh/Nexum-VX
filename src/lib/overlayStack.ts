/**
 * Tracks the overlays currently open (modals, drawers, palettes, menus) so a
 * single Escape press closes only the topmost one.
 */
const stack: string[] = []

let counter = 0

export function pushOverlay(): string {
  counter += 1
  const id = `overlay-${counter}`
  stack.push(id)
  return id
}

export function popOverlay(id: string): void {
  const index = stack.lastIndexOf(id)
  if (index !== -1) stack.splice(index, 1)
}

export function isTopOverlay(id: string): boolean {
  return stack.length > 0 && stack[stack.length - 1] === id
}

/** How many overlays are open right now. */
export function overlayDepth(): number {
  return stack.length
}