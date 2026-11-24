import { useEffect, useState } from 'react'

export type AmbienceLevel = 'off' | 'subtle' | 'rich'

const KEY = 'nexum.ambience'
export const AMBIENCE_EVENT = 'nexum:ambience'

/** Routes that carry the hero glyph band. Project and document pages never do. */
export const HERO_ROUTES = ['/', '/projects', '/knowledge', '/findings', '/decisions', '/outputs']

export function isHeroRoute(pathname: string): boolean {
  return HERO_ROUTES.includes(pathname)
}

export function normalizeAmbience(value: unknown): AmbienceLevel {
  return value === 'off' || value === 'rich' || value === 'subtle' ? value : 'subtle'
}

export function readAmbience(storage: Pick<Storage, 'getItem'> = window.localStorage): AmbienceLevel {
  try {
    return normalizeAmbience(storage.getItem(KEY))
  } catch {
    return 'subtle'
  }
}

export function writeAmbience(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  level: AmbienceLevel,
): void {
  try {
    storage.setItem(KEY, level)
  } catch {
    // Privacy mode: the session keeps the in-memory choice.
  }

  window.dispatchEvent(new CustomEvent(AMBIENCE_EVENT, { detail: level }))
}

/** Live ambience level, shared across the shell and Settings. */
export function useAmbience(): [AmbienceLevel, (level: AmbienceLevel) => void] {
  const [level, setLevel] = useState<AmbienceLevel>(() => readAmbience())

  useEffect(() => {
    const onChange = () => setLevel(readAmbience())
    window.addEventListener(AMBIENCE_EVENT, onChange)
    window.addEventListener('storage', onChange)
    return () => {
      window.removeEventListener(AMBIENCE_EVENT, onChange)
      window.removeEventListener('storage', onChange)
    }
  }, [])

  const update = (next: AmbienceLevel) => {
    setLevel(next)
    writeAmbience(window.localStorage, next)
  }

  return [level, update]
}
