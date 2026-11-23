import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'prefix'> {
  label?: string
  hint?: string
  error?: string
  /** Leading adornment inside the field. */
  prefix?: ReactNode
  /** Trailing adornment inside the field. */
  suffix?: ReactNode
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { id, label, hint, error, prefix, suffix, className, ...props },
  ref,
) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={inputId} className="text-small font-medium text-text">
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {prefix && (
          <span className="pointer-events-none absolute left-3 flex items-center text-text-faint">
            {prefix}
          </span>
        )}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            'h-10 w-full rounded-sm border bg-bg px-3 text-sm text-text shadow-[inset_0_1px_2px_rgb(0_0_0/0.25)]',
            'transition-[border-color,box-shadow] duration-120 ease-nexum',
            'placeholder:text-text-faint disabled:cursor-not-allowed disabled:opacity-60',
            'focus:outline-none focus:shadow-[0_0_0_3px_var(--primary-soft)]',
            'focus-visible:outline-none',
            error
              ? 'border-evidence-conflicting focus:border-evidence-conflicting'
              : 'border-border-field focus:border-primary',
            Boolean(prefix) && 'pl-9',
            Boolean(suffix) && 'pr-10',
            className,
          )}
          {...props}
        />
        {suffix && (
          <span className="absolute right-3 flex items-center text-text-faint">{suffix}</span>
        )}
      </div>
      {error ? (
        <p id={`${inputId}-error`} className="text-small text-evidence-conflicting">
          {error}
        </p>
      ) : hint ? (
        <p id={`${inputId}-hint`} className="text-small text-text-faint">
          {hint}
        </p>
      ) : null}
    </div>
  )
})
