import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { formatCount } from '@/lib/format'

export interface TabItem {
  id: string
  label: string
  badge?: number
}

interface TabsProps {
  items: TabItem[]
  value: string
  onChange: (id: string) => void
  className?: string
  'aria-label'?: string
}

export function Tabs({ items, value, onChange, className, 'aria-label': ariaLabel }: TabsProps) {
  const listRef = useRef<HTMLDivElement>(null)
  const buttonRefs = useRef(new Map<string, HTMLButtonElement>())
  const [indicator, setIndicator] = useState({ left: 0, width: 0 })

  useEffect(() => {
    const list = listRef.current
    const active = buttonRefs.current.get(value)
    if (!list || !active) return

    const measure = () => {
      setIndicator({ left: active.offsetLeft, width: active.offsetWidth })
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(list)
    return () => observer.disconnect()
  }, [value, items])

  const moveFocus = (direction: 1 | -1) => {
    const index = items.findIndex((item) => item.id === value)
    const next = items[(index + direction + items.length) % items.length]
    if (next) {
      onChange(next.id)
      buttonRefs.current.get(next.id)?.focus()
    }
  }

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={ariaLabel}
      className={cn('relative flex items-center gap-1 overflow-x-auto border-b border-border', className)}
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight') {
          event.preventDefault()
          moveFocus(1)
        } else if (event.key === 'ArrowLeft') {
          event.preventDefault()
          moveFocus(-1)
        }
      }}
    >
      {items.map((item) => {
        const selected = item.id === value
        return (
          <button
            key={item.id}
            ref={(node) => {
              if (node) buttonRefs.current.set(item.id, node)
              else buttonRefs.current.delete(item.id)
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(item.id)}
            className={cn(
              'relative flex h-9 items-center gap-2 px-3 text-sm transition-colors duration-120',
              selected ? 'text-text' : 'text-text-muted hover:text-text',
            )}
          >
            <span className="whitespace-nowrap">{item.label}</span>
            {item.badge !== undefined && item.badge > 0 && (
              <span
                className={cn(
                  'tabular rounded-full px-1.5 py-0.5 text-micro font-semibold',
                  selected ? 'bg-primary-fill text-primary' : 'bg-surface-2 text-text-faint',
                )}
              >
                {formatCount(item.badge)}
              </span>
            )}
          </button>
        )
      })}
      <span
        aria-hidden
        className="absolute bottom-0 h-0.5 rounded-full bg-primary transition-[left,width] duration-[var(--motion-spring)] ease-spring"
        style={{ left: indicator.left, width: indicator.width }}
      >
        <span className="absolute -right-0.5 top-1/2 h-1 w-1 -translate-y-1/2 rounded-full bg-gold" />
      </span>
    </div>
  )
}
