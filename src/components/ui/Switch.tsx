import { useId } from 'react'
import { cn } from '@/lib/utils'

export interface SwitchProps {
  checked: boolean
  onChange: (checked: boolean) => void
  label?: string
  description?: string
  disabled?: boolean
  className?: string
  id?: string
}

export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  className,
  id,
}: SwitchProps) {
  const generatedId = useId()
  const switchId = id ?? generatedId
  const descriptionId = description ? `${switchId}-description` : undefined

  return (
    <div className={cn('flex items-start gap-3', className)}>
      <button
        id={switchId}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={descriptionId}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-180 ease-nexum',
          'disabled:cursor-not-allowed disabled:opacity-55',
          checked ? 'border-primary bg-primary' : 'border-border-strong bg-surface-2',
        )}
      >
        <span
          aria-hidden
          className={cn(
            'block h-3.5 w-3.5 rounded-full bg-text shadow-e1 transition-transform duration-180 ease-nexum',
            checked ? 'translate-x-[18px] bg-bg' : 'translate-x-[3px]',
          )}
        />
      </button>
      {(label || description) && (
        <label htmlFor={switchId} className="min-w-0 cursor-pointer">
          {label && <span className="block text-sm text-text">{label}</span>}
          {description && (
            <span id={descriptionId} className="mt-0.5 block text-small text-text-faint">
              {description}
            </span>
          )}
        </label>
      )}
    </div>
  )
}
