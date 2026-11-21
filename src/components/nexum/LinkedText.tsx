import { useMemo, type ReactNode } from 'react'
import { RecordChip } from '@/components/nexum/RecordChip'
import { normaliseRef, REF_PATTERN } from '@/lib/refs'
import { cn } from '@/lib/utils'

interface LinkedTextProps {
  text: string
  onOpen?: (refId: string) => void
  knownRefs?: Set<string>
  className?: string
}

function buildParts(text: string, onOpen?: (refId: string) => void, knownRefs?: Set<string>) {
  const pattern = new RegExp(REF_PATTERN.source, 'gi')
  const parts: ReactNode[] = []
  let lastIndex = 0

  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0

    if (index > lastIndex) {
      parts.push(text.slice(lastIndex, index))
    }

    const refId = normaliseRef(match[0])

    parts.push(
      <RecordChip
        key={`${refId}-${index}`}
        refId={refId}
        onOpen={onOpen}
        known={knownRefs ? knownRefs.has(refId) : true}
      />,
    )

    lastIndex = index + match[0].length
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex))
  }

  return parts
}

/** Renders plain text with every record reference turned into a RecordChip. */
export function LinkedText({ text, onOpen, knownRefs, className }: LinkedTextProps) {
  const parts = useMemo(() => buildParts(text, onOpen, knownRefs), [text, onOpen, knownRefs])

  return <p className={cn('text-sm leading-relaxed text-text', className)}>{parts}</p>
}
