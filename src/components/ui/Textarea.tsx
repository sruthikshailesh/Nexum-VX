import { forwardRef, useId, type TextareaHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string
  hint?: string
  error?: string
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { id, label, hint, error, className, rows = 4, ...props },
  ref,
) {
  const generatedId = useId()
  const textareaId = id ?? generatedId
  const describedBy = error ? `${textareaId}-error` : hint ? `${textareaId}-hint` : undefined

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={textareaId} className="text-small font-medium text-text">
          {label}
        </label>
      )}
      <textarea
        ref={ref}
        id={textareaId}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          'w-full resize-y rounded-sm border bg-bg px-3 py-2 text-sm text-text shadow-[inset_0_1px_2px_rgb(0_0_0/0.25)]',
          'transition-[border-color,box-shadow] duration-120 ease-nexum',
          'placeholder:text-text-faint disabled:cursor-not-allowed disabled:opacity-60',
          'focus:outline-none focus:shadow-[0_0_0_3px_var(--primary-soft)] focus-visible:outline-none',
          error
            ? 'border-evidence-conflicting focus:border-evidence-conflicting'
            : 'border-border-field focus:border-primary',
          className,
        )}
        {...props}
      />
      {error ? (
        <p id={`${textareaId}-error`} className="text-small text-evidence-conflicting">
          {error}
        </p>
      ) : hint ? (
        <p id={`${textareaId}-hint`} className="text-small text-text-faint">
          {hint}
        </p>
      ) : null}
    </div>
  )
})
