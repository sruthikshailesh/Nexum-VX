import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/utils'

type Side = 'top' | 'right' | 'bottom' | 'left'

interface TooltipProps {
  content: ReactNode
  children: ReactNode
  side?: Side
  delay?: number
  className?: string
  triggerClassName?: string
}

interface Position {
  left: number
  top: number
  transform: string
}

const OFFSET = 8

export function Tooltip({
  content,
  children,
  side = 'top',
  delay = 150,
  className,
  triggerClassName,
}: TooltipProps) {
  const triggerRef = useRef<HTMLSpanElement>(null)
  const timer = useRef<number | null>(null)
  const [position, setPosition] = useState<Position | null>(null)
  const id = useId()

  const show = () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      const rect = triggerRef.current?.getBoundingClientRect()
      if (!rect) return

      switch (side) {
        case 'top':
          setPosition({
            left: rect.left + rect.width / 2,
            top: rect.top - OFFSET,
            transform: 'translate(-50%, -100%)',
          })
          break
        case 'bottom':
          setPosition({
            left: rect.left + rect.width / 2,
            top: rect.bottom + OFFSET,
            transform: 'translate(-50%, 0)',
          })
          break
        case 'left':
          setPosition({
            left: rect.left - OFFSET,
            top: rect.top + rect.height / 2,
            transform: 'translate(-100%, -50%)',
          })
          break
        case 'right':
          setPosition({
            left: rect.right + OFFSET,
            top: rect.top + rect.height / 2,
            transform: 'translate(0, -50%)',
          })
          break
      }
    }, delay)
  }

  const hide = () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current)
      timer.current = null
    }
    setPosition(null)
  }

  useEffect(() => {
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current)
    }
  }, [])

  return (
    <>
      <span
        ref={triggerRef}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        aria-describedby={position ? id : undefined}
        className={cn('inline-flex', triggerClassName)}
      >
        {children}
      </span>
      {position &&
        createPortal(
          <div
            role="tooltip"
            id={id}
            style={{
              left: position.left,
              top: position.top,
              transform: position.transform,
            }}
            className={cn(
              'pointer-events-none fixed z-dropdown max-w-[260px] rounded-sm border border-border-strong bg-surface-3 px-2.5 py-1.5 text-small text-text shadow-e2',
              className,
            )}
          >
            {content}
          </div>,
          document.body,
        )}
    </>
  )
}
