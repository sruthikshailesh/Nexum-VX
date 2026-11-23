import { forwardRef, useId, type InputHTMLAttributes } from 'react'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string
  description?: string
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { id, label, description, className, disabled, ...props },
  ref,
) {
  const generatedId = useId()
  const inputId = id ?? generatedId

  return (
    <label
      htmlFor={inputId}
      className={cn(
        'group flex items-start gap-2.5 text-sm',
        disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
        className,
      )}
    >
      <input ref={ref} id={inputId} type="checkbox" className="peer sr-only" disabled={disabled} {...props} />
      <span
        aria-hidden
        className={cn(
          'mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-[5px] border border-border-strong bg-bg',
          'transition-[background-color,border-color,box-shadow] duration-120 ease-nexum',
          'peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary',
          'peer-checked:border-primary peer-checked:bg-primary',
          'peer-checked:[&_svg]:opacity-100',
          'group-hover:border-primary-border',
        )}
      >
        <Check className="h-3 w-3 text-bg opacity-0 transition-opacity duration-120" strokeWidth={3} />
      </span>
      {(label || description) && (
        <span className="min-w-0">
          {label && <span className="block text-sm text-text">{label}</span>}
          {description && <span className="mt-0.5 block text-small text-text-faint">{description}</span>}
        </span>
      )}
    </label>
  )
})
