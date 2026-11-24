/**
 * A tiny counter for long-running operations. Components call beginActivity()
 * before awaiting work and invoke the returned function when it settles; the
 * shell shows a thin gradient sweep while the count is above zero.
 */
type Listener = (active: number) => void

const listeners = new Set<Listener>()
let active = 0

function emit(): void {
  for (const listener of listeners) listener(active)
}

export function beginActivity(): () => void {
  active += 1
  emit()
  let done = false

  return () => {
    if (done) return
    done = true
    active = Math.max(0, active - 1)
    emit()
  }
}

export function subscribeActivity(listener: Listener): () => void {
  listeners.add(listener)
  listener(active)
  return () => {
    listeners.delete(listener)
  }
}

export function activeOperations(): number {
  return active
}
