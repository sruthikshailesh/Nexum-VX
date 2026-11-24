export type DunkSoundName = 'crumple' | 'rim' | 'bounce' | 'swish'

const STORAGE_KEY = 'nexum.dunk.sound'

let context: AudioContext | null = null
let enabled = false
let noise: AudioBuffer | null = null

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

export function isDunkSoundEnabled(): boolean {
  return storage()?.getItem(STORAGE_KEY) === 'on'
}

export function setDunkSoundEnabled(next: boolean): void {
  enabled = next
  try {
    storage()?.setItem(STORAGE_KEY, next ? 'on' : 'off')
  } catch {
    // Storage can be unavailable in private modes; sound still works.
  }

  if (!next) {
    void context?.suspend().catch(() => undefined)
  }
}

/** Called from the Dunk it click, so the AudioContext is created on a gesture. */
export function primeDunkSound(): void {
  enabled = isDunkSoundEnabled()

  if (!enabled || typeof window === 'undefined') {
    return
  }

  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext

    if (!Ctor) {
      return
    }

    context ??= new Ctor()
    void context.resume().catch(() => undefined)
  } catch {
    context = null
  }
}

function getNoise(ctx: AudioContext): AudioBuffer {
  if (noise) {
    return noise
  }

  const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.4, ctx.sampleRate)
  const data = buffer.getChannelData(0)

  for (let i = 0; i < data.length; i += 1) {
    data[i] = Math.random() * 2 - 1
  }

  noise = buffer
  return buffer
}

function playNoise(ctx: AudioContext, duration: number, frequency: number, q: number): void {
  const source = ctx.createBufferSource()
  source.buffer = getNoise(ctx)
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = frequency
  filter.Q.value = q
  const gain = ctx.createGain()
  const now = ctx.currentTime
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(0.16, now + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
  source.connect(filter).connect(gain).connect(ctx.destination)
  source.start(now)
  source.stop(now + duration + 0.02)
}

function playTone(ctx: AudioContext, frequency: number, endFrequency: number, duration: number): void {
  const oscillator = ctx.createOscillator()
  const gain = ctx.createGain()
  const now = ctx.currentTime
  oscillator.type = 'sine'
  oscillator.frequency.setValueAtTime(frequency, now)
  oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, endFrequency), now + duration)
  gain.gain.setValueAtTime(0.12, now)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
  oscillator.connect(gain).connect(ctx.destination)
  oscillator.start(now)
  oscillator.stop(now + duration + 0.02)
}

/** Best-effort synthesis; silently does nothing when unsupported or disabled. */
export function playDunkSound(name: DunkSoundName): void {
  if (!enabled || !context || context.state !== 'running') {
    return
  }

  try {
    switch (name) {
      case 'crumple':
        playNoise(context, 0.18, 1400, 0.7)
        playNoise(context, 0.1, 2600, 1.2)
        break
      case 'rim':
        playTone(context, 1860, 1500, 0.16)
        break
      case 'bounce':
        playTone(context, 180, 70, 0.18)
        break
      case 'swish':
        playNoise(context, 0.24, 3200, 0.9)
        break
    }
  } catch {
    // Audio is optional polish, never a failure path.
  }
}
