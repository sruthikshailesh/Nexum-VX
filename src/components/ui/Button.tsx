import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { Spinner } from '@/components/ui/Spinner'
import { cn } from '@/lib/utils'
import type { ButtonSize, ButtonVariant } from '@/types'

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'btn-glint overflow-hidden bg-primary text-bg shadow-[inset_0_1px_0_var(--highlight)] hover:bg-primary-hover active:bg-primary-press',
  secondary:
    'border border-border-strong bg-surface text-text shadow-e1 hover:border-primary-border hover:bg-surface-2',
  ghost: 'text-text-muted hover:bg-surface-2 hover:text-text',
  danger:
    'border border-evidence-conflicting-border bg-evidence-conflicting-soft text-evidence-conflicting hover:border-evidence-conflicting',
  attention: 'border border-gold-border bg-gold-soft text-gold hover:border-gold',
}

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 gap-1.5 px-3 text-small',
  md: 'h-9 gap-2 px-4 text-sm',
  lg: 'h-11 gap-2 px-5 text-sm',
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  /** Square icon-only button. Always pass an aria-label. */
  iconOnly?: boolean
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    className,
    variant = 'primary',
    size = 'md',
    loading = false,
    iconOnly = false,
    disabled,
    type = 'button',
    children,
    ...props
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'relative inline-flex select-none items-center justify-center rounded-md font-medium',
        'transition-[background-color,border-color,color,transform,box-shadow] duration-120 ease-nexum',
        'active:scale-[0.98] motion-reduce:active:scale-100',
        'disabled:cursor-not-allowed disabled:opacity-55 disabled:active:scale-100',
        iconOnly && 'aspect-square px-0',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...props}
    >
      {/* Children stay mounted while loading so the button keeps its width. */}
      <span className={cn('inline-flex items-center gap-2', loading && 'invisible')}>
        {children}
      </span>
      {loading && (
        <span className="absolute inset-0 grid place-items-center">
          <Spinner size="sm" label="Loading" />
        </span>
      )}
    </button>
  )
})
