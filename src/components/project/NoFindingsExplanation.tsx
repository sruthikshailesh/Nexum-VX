import { Link2, SearchCheck } from 'lucide-react'

const RULE_CHECKS = [
  'A removal discussed after an older document that still describes the removed thing.',
  'An issue and a task that reference each other but name different owners.',
  'A blocked_by link whose blocker is missing, or is still open.',
  'A PR or commit that changes payment, auth or schema logic without a stated reason.',
  'An open issue that already has an open pull request.',
  'A closed issue with a merged pull request.',
]

export const NO_LINKS_HINT =
  "No links between records were found. Add 'references' or 'blocked_by' fields so NEXUM can connect them."

interface NoFindingsExplanationProps {
  /** Records the analysis read. */
  records: number
  /** Links the analysis graph found between those records. */
  links: number
}

/**
 * Shown instead of an empty list when analysis succeeded and no rule matched.
 * It reports what was checked so "no findings" is not mistaken for success copy.
 */
export function NoFindingsExplanation({ records, links }: NoFindingsExplanationProps) {
  return (
    <div className="space-y-4 rounded-xl border border-border bg-surface p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-surface-2 text-muted">
          <SearchCheck aria-hidden className="h-4 w-4" />
        </span>
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-medium text-text">
            Analysed {records} {records === 1 ? 'record' : 'records'} and {links}{' '}
            {links === 1 ? 'link' : 'links'}. No rule matched.
          </p>
          <p className="text-sm text-muted">
            This is a result, not a failure: the rules ran over every record and found nothing to
            flag.
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
          What the rules look for
        </p>
        <ul className="space-y-1.5">
          {RULE_CHECKS.map((check) => (
            <li key={check} className="flex gap-2 text-xs leading-relaxed text-muted">
              <span aria-hidden className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-border" />
              <span>{check}</span>
            </li>
          ))}
        </ul>
      </div>

      {links === 0 && (
        <p className="flex gap-2 rounded-lg border border-evidence-partial bg-surface-2 px-3 py-2 text-xs leading-relaxed text-muted">
          <Link2 aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-evidence-partial" />
          <span>{NO_LINKS_HINT}</span>
        </p>
      )}
    </div>
  )
}
