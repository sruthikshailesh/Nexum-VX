import { useEffect, useId, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
}

export interface SelectProps {
  id?: string
  value: string
  onChange: (value: string) => void
  options: SelectOption[]
  label?: string
  placeholder?: string
  hint?: string
  error?: string
  disabled?: boolean
  className?: string
  'aria-label'?: string
}

/** Custom listbox with full keyboard support: arrows, Home/End, Enter, Escape. */
export function Select({
  id,
  value,
  onChange,
  options,
  label,
  placeholder = 'Select…',
  hint,
  error,
  disabled = false,
  className,
  'aria-label': ariaLabel,
}: SelectProps) {
  const generatedId = useId()
  const selectId = id ?? generatedId
  const buttonRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [highlighted, setHighlighted] = useState(() =>
    Math.max(0, options.findIndex((option) => option.value === value)),
  )

  const selected = options.find((option) => option.value === value)

  useEffect(() => {
    if (!open) return

    const handlePointer = (event: MouseEvent) => {
      const target = event.target as Node
      if (!listRef.current?.contains(target) && !buttonRef.current?.contains(target)) {
        setOpen(false)
      }
    }

    document.addEventListener('mousedown', handlePointer)
    return () => document.removeEventListener('mousedown', handlePointer)
  }, [open])

  useEffect(() => {
    if (!open) return
    const active = listRef.current?.querySelector<HTMLElement>('[data-active="true"]')
    active?.scrollIntoView({ block: 'nearest' })
  }, [open, highlighted])

  const commit = (option: SelectOption) => {
    if (option.disabled) return
    onChange(option.value)
    setOpen(false)
    buttonRef.current?.focus()
  }

  const move = (direction: 1 | -1) => {
    if (options.length === 0) return
    let next = highlighted
    for (let step = 0; step < options.length; step += 1) {
      next = (next + direction + options.length) % options.length
      if (!options[next].disabled) break
    }
    setHighlighted(next)
  }

  const describedBy = error ? `${selectId}-error` : hint ? `${selectId}-hint` : undefined

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label && (
        <label htmlFor={selectId} className="text-small font-medium text-text">
          {label}
        </label>
      )}
      <div className="relative">
        <button
          ref={buttonRef}
          id={selectId}
          type="button"
          role="combobox"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={ariaLabel}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          disabled={disabled}
          onClick={() => {
            setOpen((state) => !state)
            setHighlighted(Math.max(0, options.findIndex((option) => option.value === value)))
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault()
              if (!open) {
                setOpen(true)
              } else {
                move(1)
              }
            } else if (event.key === 'ArrowUp') {
              event.preventDefault()
              if (!open) {
                setOpen(true)
              } else {
                move(-1)
              }
            } else if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              if (open) {
                const option = options[highlighted]
                if (option) commit(option)
              } else {
                setOpen(true)
              }
            } else if (event.key === 'Escape' && open) {
              event.preventDefault()
              setOpen(false)
            } else if (event.key === 'Home' && open) {
              event.preventDefault()
              setHighlighted(0)
            } else if (event.key === 'End' && open) {
              event.preventDefault()
              setHighlighted(options.length - 1)
            }
          }}
          className={cn(
            'flex h-10 w-full items-center gap-2 rounded-sm border bg-bg px-3 text-left text-sm shadow-[inset_0_1px_2px_rgb(0_0_0/0.25)]',
            'transition-[border-color,box-shadow] duration-120 ease-nexum',
            'disabled:cursor-not-allowed disabled:opacity-60',
            'focus:border-primary focus:outline-none focus:shadow-[0_0_0_3px_var(--primary-soft)]',
            'focus-visible:outline-none',
            error ? 'border-evidence-conflicting' : 'border-border-field',
          )}
        >
          <span className={cn('min-w-0 flex-1 truncate', selected ? 'text-text' : 'text-text-faint')}>
            {selected?.label ?? placeholder}
          </span>
          <ChevronDown
            aria-hidden
            className={cn(
              'h-4 w-4 shrink-0 text-text-faint transition-transform duration-180 ease-nexum',
              open && 'rotate-180',
            )}
          />
        </button>

        {open && (
          <div
            ref={listRef}
            role="listbox"
            aria-labelledby={label ? selectId : undefined}
            aria-label={!label ? ariaLabel : undefined}
            className="absolute left-0 right-0 top-full z-dropdown mt-1 max-h-64 overflow-y-auto rounded-md border border-border-strong bg-surface-3 p-1 shadow-e2"
          >
            {options.length === 0 ? (
              <p className="px-2.5 py-2 text-small text-text-muted">No options</p>
            ) : (
              options.map((option, index) => {
                const isSelected = option.value === value
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    aria-disabled={option.disabled || undefined}
                    data-active={index === highlighted}
                    disabled={option.disabled}
                    onMouseEnter={() => setHighlighted(index)}
                    onClick={() => commit(option)}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-sm px-2.5 py-2 text-left text-sm transition-colors duration-120',
                      index === highlighted ? 'bg-primary-fill text-text' : 'text-text-muted',
                      option.disabled && 'cursor-not-allowed opacity-50',
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate">{option.label}</span>
                    {isSelected && <Check aria-hidden className="h-3.5 w-3.5 text-primary" />}
                  </button>
                )
              })
            )}
          </div>
        )}
      </div>
      {error ? (
        <p id={`${selectId}-error`} className="text-small text-evidence-conflicting">
          {error}
        </p>
      ) : hint ? (
        <p id={`${selectId}-hint`} className="text-small text-text-faint">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
