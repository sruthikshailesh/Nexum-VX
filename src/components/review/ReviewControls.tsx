import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/utils'
import type { ReviewDecision } from '@/lib/review'
import type { FindingRow } from '@/types/database'

interface ReviewControlsProps {
  finding: FindingRow
  onAction: (decision: ReviewDecision, finding: FindingRow) => void
  onReopen: (finding: FindingRow) => void
  size?: 'sm' | 'md'
  showHints?: boolean
  className?: string
}

const SHORTCUTS: Array<{ decision: ReviewDecision; label: string; key: string }> = [
  { decision: 'accepted', label: 'Accept', key: 'A' },
  { decision: 'corrected', label: 'Correct', key: 'C' },
  { decision: 'rejected', label: 'Reject', key: 'R' },
]

export function ReviewControls({
  finding,
  onAction,
  onReopen,
  size = 'sm',
  showHints = false,
  className,
}: ReviewControlsProps) {
  if (finding.review_status !== 'pending') {
    return (
      <div className={cn('flex flex-wrap items-center gap-2', className)}>
        <Button
          variant="secondary"
          size={size}
          onClick={() => onReopen(finding)}
          title={showHints ? 'Reopen finding (U)' : undefined}
        >
          Reopen
          {showHints && <Kbd>U</Kbd>}
        </Button>
      </div>
    )
  }

  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      {SHORTCUTS.map(({ decision, label, key }) => (
        <Button
          key={decision}
          variant="secondary"
          size={size}
          onClick={() => onAction(decision, finding)}
          title={showHints ? `${label} finding (${key})` : undefined}
          aria-label={`${label} finding: ${finding.title}`}
        >
          {label}
          {showHints && <Kbd>{key}</Kbd>}
        </Button>
      ))}
    </div>
  )
}

function Kbd({ children }: { children: string }) {
  return (
    <kbd className="ml-0.5 rounded border border-border bg-bg px-1 font-mono text-[10px] leading-4 text-muted">
      {children}
    </kbd>
  )
}
