export const SPARKLE_EVENT = 'nexum:sparkle'

/**
 * Request a short gold sparkle burst. Visual only; the shell listener renders
 * 12 particles for about 600ms and ignores the request under reduced motion.
 */
export function triggerSparkles(): void {
  window.dispatchEvent(new Event(SPARKLE_EVENT))
}
