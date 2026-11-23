import { useRef, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { PROJECT_TABS, projectTabPath, type ProjectTabKey } from '@/lib/projectTabs'
import { cn } from '@/lib/utils'

interface ProjectTabsProps {
  projectId: string
  active: ProjectTabKey
  /** Distinguishes the in-page tab ids from the compact sticky copy. */
  idPrefix?: string
  compact?: boolean
}

/** Route-based tabs with a sliding purple underline and arrow-key navigation. */
export function ProjectTabs({
  projectId,
  active,
  idPrefix = 'project-tab',
  compact = false,
}: ProjectTabsProps) {
  const listRef = useRef<HTMLDivElement>(null)
  const activeIndex = Math.max(
    0,
    PROJECT_TABS.findIndex((tab) => tab.key === active),
  )

  const handleKeyDown = (event: KeyboardEvent<HTMLAnchorElement>, index: number) => {
    const count = PROJECT_TABS.length
    let next = -1

    if (event.key === 'ArrowRight') {
      next = (index + 1) % count
    } else if (event.key === 'ArrowLeft') {
      next = (index - 1 + count) % count
    } else if (event.key === 'Home') {
      next = 0
    } else if (event.key === 'End') {
      next = count - 1
    }

    if (next === -1) {
      return
    }

    event.preventDefault()
    const tabs = listRef.current?.querySelectorAll<HTMLAnchorElement>('[role="tab"]')
    const target = tabs?.[next]

    if (target) {
      target.focus()
      target.click()
    }
  }

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label="Project sections"
      className={cn(
        'relative flex w-full overflow-x-auto border-b border-border',
        compact && 'border-b-0',
      )}
    >
      {PROJECT_TABS.map((tab, index) => {
        const selected = tab.key === active

        return (
          <Link
            key={tab.key}
            to={projectTabPath(projectId, tab.key)}
            role="tab"
            id={`${idPrefix}-${tab.key}`}
            aria-selected={selected}
            aria-controls={`project-panel-${tab.key}`}
            tabIndex={selected ? 0 : -1}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={cn(
              'flex min-w-[78px] flex-1 basis-0 items-center justify-center whitespace-nowrap px-2 pb-2.5 text-sm font-medium transition-colors',
              compact ? 'pt-1.5 text-xs' : 'pt-2',
              selected ? 'text-text' : 'text-muted hover:text-text',
            )}
          >
            {tab.label}
          </Link>
        )
      })}

      <span
        aria-hidden
        className="pointer-events-none absolute bottom-0 left-0 h-0.5 bg-primary transition-transform duration-200 ease-out"
        style={{
          width: `${100 / PROJECT_TABS.length}%`,
          transform: `translateX(${activeIndex * 100}%)`,
        }}
      />
    </div>
  )
}
