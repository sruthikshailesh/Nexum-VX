import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, Info, X, XCircle, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  ToastContext,
  type ToastAction,
  type ToastOptions,
  type ToastVariant,
} from '@/lib/toast-context'

interface ToastRecord {
  id: string
  title: string
  description?: string
  variant: ToastVariant
  actions?: ToastAction[]
  duration: number
}

const VARIANT_STYLES: Record<ToastVariant, { icon: LucideIcon; className: string }> = {
  default: { icon: Info, className: 'text-primary' },
  success: { icon: CheckCircle2, className: 'text-evidence-verified' },
  error: { icon: XCircle, className: 'text-evidence-conflicting' },
}

const DEFAULT_DURATION = 5000

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastRecord[]>([])
  const [pausedId, setPausedId] = useState<string | null>(null)
  const timers = useRef(new Map<string, number>())

  const dismiss = useCallback((id: string) => {
    const timer = timers.current.get(id)

    if (timer !== undefined) {
      window.clearTimeout(timer)
      timers.current.delete(id)
    }

    setPausedId((current) => (current === id ? null : current))
    setToasts((current) => current.filter((item) => item.id !== id))
  }, [])

  const startTimer = useCallback(
    (id: string, duration: number) => {
      const existing = timers.current.get(id)
      if (existing !== undefined) window.clearTimeout(existing)
      if (duration <= 0) return

      const timer = window.setTimeout(() => {
        timers.current.delete(id)
        setToasts((current) => current.filter((item) => item.id !== id))
      }, duration)

      timers.current.set(id, timer)
    },
    [],
  )

  const toast = useCallback(
    (options: ToastOptions): string => {
      const id = crypto.randomUUID()
      // Action buttons need time to be noticed and clicked.
      const duration = options.duration ?? (options.actions?.length ? 12_000 : DEFAULT_DURATION)

      setToasts((current) => [
        ...current,
        {
          id,
          title: options.title,
          description: options.description,
          variant: options.variant ?? 'default',
          actions: options.actions,
          duration,
        },
      ])

      startTimer(id, duration)
      return id
    },
    [startTimer],
  )

  useEffect(() => {
    const activeTimers = timers.current

    return () => {
      activeTimers.forEach((timer) => window.clearTimeout(timer))
      activeTimers.clear()
    }
  }, [])

  const value = useMemo(() => ({ toast, dismiss }), [toast, dismiss])

  return (
    <ToastContext.Provider value={value}>
      {children}
      {createPortal(
        <div
          role="region"
          aria-label="Notifications"
          aria-live="polite"
          className="pointer-events-none fixed bottom-4 right-4 z-toast flex w-full max-w-sm flex-col gap-2"
        >
          {toasts.map((item) => {
            const { icon: Icon, className } = VARIANT_STYLES[item.variant]
            const paused = pausedId === item.id

            return (
              <div
                key={item.id}
                onMouseEnter={() => {
                  const timer = timers.current.get(item.id)
                  if (timer !== undefined) {
                    window.clearTimeout(timer)
                    timers.current.delete(item.id)
                  }
                  setPausedId(item.id)
                }}
                onMouseLeave={() => {
                  setPausedId((current) => (current === item.id ? null : current))
                  startTimer(item.id, item.duration)
                }}
                className="pointer-events-auto relative flex items-start gap-3 overflow-hidden rounded-md border border-border-strong bg-surface-3 p-4 shadow-e2 animate-toast-in"
              >
                <Icon aria-hidden className={cn('mt-0.5 h-4 w-4 shrink-0', className)} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-text">{item.title}</p>
                  {item.description && (
                    <p className="mt-1 text-sm text-text-muted">{item.description}</p>
                  )}
                  {item.actions && item.actions.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {item.actions.map((action) => (
                        <button
                          key={action.label}
                          type="button"
                          onClick={() => {
                            action.onClick()
                            dismiss(item.id)
                          }}
                          className="rounded-sm border border-primary-border bg-primary-soft px-2 py-1 text-small font-medium text-primary transition-colors duration-120 hover:border-primary hover:text-primary-hover"
                        >
                          {action.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(item.id)}
                  aria-label="Dismiss notification"
                  className="rounded-sm p-1 text-text-faint transition-colors duration-120 hover:bg-surface hover:text-text"
                >
                  <X className="h-4 w-4" />
                </button>
                {item.duration > 0 && (
                  <span
                    aria-hidden
                    className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-primary opacity-60 animate-toast-progress"
                    style={{
                      animationDuration: `${item.duration}ms`,
                      animationPlayState: paused ? 'paused' : 'running',
                    }}
                  />
                )}
              </div>
            )
          })}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  )
}
