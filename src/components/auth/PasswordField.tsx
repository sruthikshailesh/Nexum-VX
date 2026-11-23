import { forwardRef, useId, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { PASSWORD_STRENGTH_LABELS, passwordStrength } from '@/lib/auth-validation'
import { cn } from '@/lib/utils'

interface PasswordFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value'> {
  label: string
  value: string
  error?: string
  hint?: string
  showStrength?: boolean
  labelAction?: ReactNode
}

export const PasswordField = forwardRef<HTMLInputElement, PasswordFieldProps>(
  function PasswordField(
    { id, label, value, error, hint, showStrength = false, labelAction, className, ...props },
    ref,
  ) {
    const generatedId = useId()
    const inputId = id ?? generatedId
    const [visible, setVisible] = useState(false)
    const score = passwordStrength(value)
    const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined

    return (
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={inputId} className="text-sm font-medium text-text">
            {label}
          </label>
          {labelAction}
        </div>

        <div className="relative">
          <input
            ref={ref}
            id={inputId}
            type={visible ? 'text' : 'password'}
            value={value}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            className={cn(
              'h-10 w-full rounded-lg border bg-bg pl-3 pr-10 text-sm text-text transition-colors',
              'placeholder:text-muted disabled:cursor-not-allowed disabled:opacity-60',
              'focus:border-primary focus:outline-none',
              error ? 'border-evidence-conflicting' : 'border-border',
              className,
            )}
            {...props}
          />
          <button
            type="button"
            onClick={() => setVisible((current) => !current)}
            aria-label={visible ? 'Hide password' : 'Show password'}
            aria-pressed={visible}
            className="absolute right-1 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted transition-colors hover:text-text"
          >
            {visible ? (
              <EyeOff aria-hidden className="h-4 w-4" />
            ) : (
              <Eye aria-hidden className="h-4 w-4" />
            )}
          </button>
        </div>

        {showStrength && value.length > 0 && (
          <div className="flex items-center gap-2">
            <div
              role="meter"
              aria-label={`Password strength: ${PASSWORD_STRENGTH_LABELS[score]}`}
              aria-valuemin={0}
              aria-valuemax={4}
              aria-valuenow={score}
              className="flex flex-1 gap-1"
            >
              {[1, 2, 3, 4].map((segment) => (
                <span
                  key={segment}
                  className={cn(
                    'h-1 flex-1 rounded-full transition-colors',
                    segment <= score
                      ? score === 4 && segment === 4
                        ? 'bg-primary'
                        : 'bg-primary'
                      : 'bg-border',
                  )}
                />
              ))}
            </div>
            <span className="w-12 text-right text-[10px] uppercase tracking-wider text-muted">
              {PASSWORD_STRENGTH_LABELS[score]}
            </span>
          </div>
        )}

        {error ? (
          <p id={`${inputId}-error`} className="text-xs text-evidence-conflicting">
            {error}
          </p>
        ) : hint ? (
          <p id={`${inputId}-hint`} className="text-xs text-muted">
            {hint}
          </p>
        ) : null}
      </div>
    )
  },
)
