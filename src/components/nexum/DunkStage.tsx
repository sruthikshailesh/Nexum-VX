import { cn } from '@/lib/utils'

export type DunkPhase = 'idle' | 'flying' | 'landed' | 'bounce'

interface DunkStageProps {
  fileName: string | null
  recordCount: number
  phase: DunkPhase
  pop: string | null
  error: string | null
  reducedMotion: boolean
}

/** Purely visual: the caller drives phases and timings. */
export function DunkStage({
  fileName,
  recordCount,
  phase,
  pop,
  error,
  reducedMotion,
}: DunkStageProps) {
  return (
    <div className="space-y-2">
      <div
        aria-hidden
        className="relative h-80 overflow-hidden rounded-xl border border-border bg-bg"
      >
        <div className="absolute inset-x-0 bottom-0 h-20 border-t border-border bg-surface" />
        <div className="absolute left-1/2 top-1/2 h-24 w-px -translate-x-1/2 bg-border" />

        <div className="absolute right-6 top-10 flex flex-col items-center">
          <div className="relative h-16 w-24 rounded-md border border-border bg-surface-2">
            <div className="absolute inset-x-4 bottom-2 h-8 rounded-sm border border-border" />
          </div>
          <div className="h-1.5 w-16 rounded-full bg-primary" />
          <svg
            viewBox="0 0 64 44"
            className={cn(
              'h-11 w-16 text-muted',
              phase === 'landed' && 'animate-net-sway motion-reduce:animate-none',
            )}
            style={{ transformOrigin: 'top center' }}
          >
            <path
              d="M2 0 L10 42 M14 0 L20 42 M26 0 L30 42 M38 0 L40 42 M50 0 L48 42 M62 0 L56 42 M2 0 L62 0 M6 14 L52 14 M9 28 L45 28"
              fill="none"
              stroke="currentColor"
              strokeWidth="1"
            />
          </svg>
        </div>

        <div className="absolute bottom-6 left-6">
          <div className="flex h-16 w-36 items-center justify-center rounded-xl border border-dashed border-border text-[10px] uppercase tracking-wider text-muted">
            Import spot
          </div>
        </div>

        {fileName && (
          <div
            className={cn(
              'absolute left-[6%] top-[58%] z-sticky w-44 rounded-lg border-2 border-primary bg-primary p-2.5 text-bg shadow-lg',
              phase === 'flying' && (reducedMotion ? 'animate-dunk-fade' : 'animate-dunk-flight'),
              phase === 'bounce' && 'animate-dunk-bounce',
            )}
          >
            <svg
              viewBox="0 0 176 72"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full text-primary opacity-70"
            >
              <path
                d="M-20 36 A 90 44 0 0 1 196 36 M-20 36 A 90 44 0 0 0 196 36"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              />
              <path
                d="M64 -10 V82 M112 -10 V82"
                fill="none"
                stroke="currentColor"
                strokeWidth="1"
              />
            </svg>
            <p className="relative truncate font-mono text-[11px] font-semibold">{fileName}</p>
            <p className="relative text-[10px] opacity-80">
              {recordCount} {recordCount === 1 ? 'record' : 'records'}
            </p>
            {error && (
              <p className="relative mt-1 line-clamp-2 rounded bg-bg px-1.5 py-1 text-[10px] font-medium text-text">
                {error}
              </p>
            )}
          </div>
        )}

        {pop && (
          <div className="absolute right-4 top-40 animate-pop-in rounded-full border border-primary-border bg-surface px-3 py-1 font-mono text-xs font-semibold text-primary">
            {pop}
          </div>
        )}
      </div>

      <p role="status" className="sr-only">
        {phase === 'flying' && fileName ? `Dunking ${fileName}` : null}
        {phase === 'landed' && pop ? pop : null}
        {phase === 'bounce' && fileName ? `${fileName} could not be imported` : null}
      </p>
    </div>
  )
}
