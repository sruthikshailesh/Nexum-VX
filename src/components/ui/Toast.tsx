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
}

const VARIANT_STYLES: Record<ToastVariant, { icon: LucideIcon; className: string }> = {
  default: { icon: Info, className: 'text-primary' },
  success: { icon: CheckCircle2, className: 'text-evidence-verified' },
  error: { icon: XCircle, className: 'text-evidence-conflicting' },
}

const DEFAULT_DURATION = 5000

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastRecord[]>([])
  const timers = useRef(new Map<string, number>())

  const dismiss = useCallback((id: string) => {
    const timer = timers.current.get(id)

    if (timer !== undefined) {
      window.clearTimeout(timer)
      timers.current.delete(id)
    }

    setToasts((current) => current.filter((item) => item.id !== id))
  }, [])

  const toast = useCallback((options: ToastOptions): string => {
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
      },
    ])

    if (duration > 0) {
      const timer = window.setTimeout(() => {
        timers.current.delete(id)
        setToasts((current) => current.filter((item) => item.id !== id))
      }, duration)

      timers.current.set(id, timer)
    }

    return id
  }, [])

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
          className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2"
        >
          {toasts.map((item) => {
            const { icon: Icon, className } = VARIANT_STYLES[item.variant]

            return (
              <div
                key={item.id}
                className="pointer-events-auto flex items-start gap-3 rounded-xl border border-border bg-surface-2 p-4 animate-toast-in"
              >
                <Icon aria-hidden className={cn('mt-0.5 h-4 w-4 shrink-0', className)} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-text">{item.title}</p>
                  {item.description && (
                    <p className="mt-1 text-sm text-muted">{item.description}</p>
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
                          className="rounded-md border border-primary-border bg-primary-soft px-2 py-1 text-xs font-medium text-primary transition-colors hover:border-primary hover:text-primary-hover"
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
                  className="rounded-md p-1 text-muted transition-colors hover:bg-surface hover:text-text"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )
          })}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  )
}
