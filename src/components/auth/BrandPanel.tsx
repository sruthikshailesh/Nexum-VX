import { useEffect, useRef, useState } from 'react'
import { KnowledgeField } from '@/components/auth/KnowledgeField'
import { Logo } from '@/components/brand/Logo'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { brand } from '@/lib/brand'
import { EvidenceStateIcon } from '@/components/ui/EvidenceStateIcon'
import { evidenceStateOrder, evidenceStates } from '@/lib/evidence'
import { cn } from '@/lib/utils'

const STATEMENT_INTERVAL = 4000
const TICKER_INTERVAL = 3000

function WorkflowStrip() {
  const containerRef = useRef<HTMLDivElement>(null)
  const nodeRefs = useRef<Array<HTMLDivElement | null>>([])
  const reducedMotion = usePrefersReducedMotion()
  const [centers, setCenters] = useState<number[]>([])
  const [active, setActive] = useState(0)

  const measure = () => {
    const container = containerRef.current
    if (!container) return
    const rect = container.getBoundingClientRect()
    const next = nodeRefs.current.map((node) => {
      if (!node) return 0
      const r = node.getBoundingClientRect()
      return r.left + r.width / 2 - rect.left
    })
    setCenters(next)
  }

  useEffect(() => {
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  useEffect(() => {
    if (reducedMotion) return
    const timer = window.setInterval(() => {
      setActive((current) => (current + 1) % brand.workflow.length)
    }, 1200)
    return () => window.clearInterval(timer)
  }, [reducedMotion])

  const pulseLeft =
    centers.length > 0 ? centers[Math.min(active, centers.length - 1)] : 0

  return (
    <div>
      <p className="mb-3 text-micro font-medium uppercase tracking-[0.22em] text-muted">
        Workflow
      </p>
      <div ref={containerRef} className="relative flex items-start justify-between gap-2">
        <div aria-hidden className="absolute left-0 right-0 top-[5px] h-px bg-border" />
        {centers.length > 0 && !reducedMotion && (
          <div
            aria-hidden
            className="absolute top-[5px] h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent shadow-glow-primary transition-[left] duration-700 ease-out motion-reduce:hidden"
            style={{ left: `${pulseLeft}px` }}
          />
        )}
        {brand.workflow.map((label, index) => (
          <div
            key={label}
            ref={(node) => {
              nodeRefs.current[index] = node
            }}
            className="relative flex flex-1 flex-col items-center gap-2"
          >
            <span
              aria-hidden
              className={cn(
                'h-2.5 w-2.5 rounded-full border transition-colors duration-300',
                active === index
                  ? 'border-accent bg-accent shadow-glow-primary'
                  : 'border-border bg-surface',
              )}
            />
            <span className="text-center font-mono text-nano uppercase leading-tight tracking-[0.1em] text-muted">
              {label}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function StatementLine({ reducedMotion }: { reducedMotion: boolean }) {
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (reducedMotion || paused) {
      return
    }

    const timer = window.setInterval(() => {
      setActive((current) => (current + 1) % brand.statements.length)
    }, STATEMENT_INTERVAL)

    return () => window.clearInterval(timer)
  }, [paused, reducedMotion])

  return (
    <>
      <div
        className="relative mt-8 min-h-[3.5rem]"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        {brand.statements.map((statement, index) => (
          <p
            key={statement}
            aria-hidden={index !== active}
            className={cn(
              'absolute inset-x-0 top-0 max-w-lg text-sm leading-relaxed text-muted transition-opacity duration-500',
              index === active ? 'opacity-100' : 'opacity-0',
            )}
          >
            {statement}
          </p>
        ))}
      </div>
      <p className="sr-only" aria-live="polite">
        {brand.statements[active]}
      </p>
    </>
  )
}

function EvidenceTicker({ reducedMotion }: { reducedMotion: boolean }) {
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (reducedMotion) {
      return
    }

    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % evidenceStateOrder.length)
    }, TICKER_INTERVAL)

    return () => window.clearInterval(timer)
  }, [reducedMotion])

  const state = evidenceStateOrder[index]
  const meta = evidenceStates[state]

  return (
    <div
      aria-label="Evidence states"
      aria-live="polite"
      aria-atomic="true"
      className="relative flex h-14 items-center overflow-hidden rounded-full border border-border bg-surface"
    >
      <div key={state} className="flex w-full animate-slide-fade items-center gap-2.5 px-4">
        <EvidenceStateIcon state={state} className={cn('h-3 w-3', meta.textClassName)} />
        <span className="shrink-0 font-mono text-micro uppercase tracking-[0.18em] text-text">
          {meta.label}
        </span>
        <span aria-hidden className="h-3 w-px shrink-0 bg-border" />
        <span className="truncate text-xs text-text">{meta.description}</span>
      </div>
    </div>
  )
}

export function BrandPanel() {
  const reducedMotion = usePrefersReducedMotion()

  return (
    <section
      aria-label="About NEXUM"
      className="relative hidden min-h-screen overflow-hidden border-r border-border bg-bg lg:flex lg:flex-col lg:px-12 lg:py-10 xl:px-16"
    >
      <KnowledgeField />

      <div
        aria-hidden
        className="pointer-events-none absolute -left-24 top-24 h-72 w-72 animate-float rounded-full bg-primary-soft blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-16 bottom-40 h-64 w-64 animate-pulse-soft rounded-full bg-gold-soft blur-3xl"
      />
      <div
        aria-hidden
        className="aurora pointer-events-none absolute inset-y-0 right-0 w-40 opacity-80"
      />

      <div className="relative z-sticky flex min-h-0 flex-1 flex-col">
        <Logo size="md" className="animate-fade-up" />

        <div className="mt-16 max-w-xl xl:mt-24">
          <h1 className="text-4xl font-semibold leading-[1.08] tracking-tight text-text xl:text-5xl">
            {brand.headline.map((line, lineIndex) => (
              <span key={lineIndex} className="block">
                {line.map((word, wordIndex) => (
                  <span
                    key={word.text}
                    className="mr-[0.28em] inline-block animate-fade-up"
                    style={{
                      animationDelay: `${(lineIndex * line.length + wordIndex) * 90}ms`,
                    }}
                  >
                    {word.gold ? (
                      <span className="text-shimmer-gold animate-shimmer">{word.text}</span>
                    ) : (
                      word.text
                    )}
                  </span>
                ))}
              </span>
            ))}
          </h1>

          <StatementLine reducedMotion={reducedMotion} />
        </div>

        <div className="mt-auto space-y-8 pt-16">
          <WorkflowStrip />
          <EvidenceTicker reducedMotion={reducedMotion} />
        </div>
      </div>
    </section>
  )
}
