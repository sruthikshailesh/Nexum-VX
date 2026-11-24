import { Component, Suspense, lazy, useState, type ReactNode } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import { RollingLoader } from '@/components/nexum/RollingLoader'
import { isDunkSoundEnabled, primeDunkSound, setDunkSoundEnabled } from '@/lib/dunk/sound'
import type { ShotPlan } from '@/lib/dunk/types'
import type { DunkCard } from './DunkScene'

const DunkScene = lazy(() => import('./DunkScene'))

export interface DunkStageProps {
  fileName: string | null
  recordCount: number
  error: string | null
  stack: DunkCard[]
  shot: ShotPlan | null
  waiting: boolean
  crumpleMs: number
  quick: boolean
  progress: { imported: number; total: number; records: number }
  reducedMotion: boolean
  onShotComplete: () => void
  onShotError: (error: unknown) => void
}

interface BoundaryProps {
  onError: (error: unknown) => void
  children: ReactNode
}

class SceneBoundary extends Component<BoundaryProps, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  componentDidCatch(error: unknown): void {
    console.error('[dunk] scene crashed', error)
    this.props.onError(error)
  }

  render(): ReactNode {
    return this.state.failed ? null : this.props.children
  }
}

function SimpleList({ fileName, reducedMotion }: { fileName: string | null; reducedMotion: boolean }) {
  if (!fileName) {
    return null
  }

  return (
    <ul aria-hidden className="absolute inset-0 flex flex-col justify-center gap-2 px-8">
      {[0, 1, 2].map((row) => (
        <li
          key={row}
          className="flex items-center gap-3 rounded-lg border border-border/60 bg-surface/50 px-3 py-2"
          style={{
            opacity: 1 - row * 0.28,
            transform: reducedMotion ? undefined : `translateY(${row * -2}px)`,
          }}
        >
          <span className="h-2 w-2 rounded-full bg-evidence-partial" />
          <span className="min-w-0 flex-1 truncate font-mono text-[10px] text-text-muted">
            {row === 0 ? fileName : 'next file'}
          </span>
          <span className="text-gold-bright">◎</span>
        </li>
      ))}
    </ul>
  )
}

export function DunkStage({
  fileName,
  recordCount,
  error,
  stack,
  shot,
  waiting,
  crumpleMs,
  quick,
  progress,
  reducedMotion,
  onShotComplete,
  onShotError,
}: DunkStageProps) {
  const [sound, setSound] = useState(isDunkSoundEnabled)

  const toggleSound = () => {
    const next = !sound
    setSound(next)
    setDunkSoundEnabled(next)

    if (next) {
      primeDunkSound()
    }
  }

  const announce = waiting
    ? `Importing ${fileName ?? 'file'}.`
    : progress.imported > 0
      ? `Imported ${progress.imported} of ${progress.total} files, ${progress.records} records`
      : ''

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between rounded-lg border border-border bg-surface px-3 py-1.5">
        <p className="font-mono text-[11px] text-text-muted">
          Imported{' '}
          <span className="font-semibold text-text">{progress.imported}</span> of{' '}
          {progress.total} files,{' '}
          <span className="font-semibold text-gold-bright">{progress.records}</span> records
        </p>
        <button
          type="button"
          onClick={toggleSound}
          aria-pressed={sound}
          aria-label={sound ? 'Mute dunk sound' : 'Enable dunk sound'}
          className="rounded p-1 text-muted transition-colors hover:bg-surface-2 hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
        </button>
      </div>

      <div className="relative aspect-[8/3] min-h-[220px] w-full overflow-hidden rounded-xl border border-border bg-bg">
        {reducedMotion ? (
          <SimpleList fileName={fileName} reducedMotion />
        ) : (
          <SceneBoundary onError={onShotError}>
            <Suspense
              fallback={
                <div className="absolute inset-0 flex items-center justify-center">
                  <RollingLoader label="preparing the court" />
                </div>
              }
            >
              <DunkScene
                fileName={fileName}
                recordCount={recordCount}
                error={error}
                stack={stack}
                shot={shot}
                waiting={waiting}
                crumpleMs={crumpleMs}
                quick={quick}
                reducedMotion={reducedMotion}
                onShotComplete={onShotComplete}
                onRenderError={onShotError}
              />
            </Suspense>
          </SceneBoundary>
        )}

        {waiting && (
          <div className="absolute bottom-5 left-5 flex items-center gap-2 rounded-full border border-border bg-surface/90 px-3 py-1.5 backdrop-blur">
            <RollingLoader className="text-[11px]" label="importing" />
          </div>
        )}
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {announce}
      </p>
    </div>
  )
}
