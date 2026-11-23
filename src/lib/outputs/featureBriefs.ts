import { normaliseRef } from '@shared/engine/refs.ts'
import type { GenerationInput, GeneratedDocument, OutputRecord } from './types'
import {
  RECORD_TYPE_LABEL,
  byDateThenRef,
  computeSourceHash,
  dateOf,
  findingItemLines,
  findingRefList,
  findingRefs,
  formatOutputDate,
  generatedDate,
  isOpenWork,
  ownerText,
  ownersToAsk,
  recordMap,
  recordRef,
  recordsIndexTable,
  section,
  sortedFindings,
  sortedRecords,
  statusText,
} from './shared'

interface Thread {
  records: OutputRecord[]
  titleRecord: OutputRecord
  title: string
  openWork: boolean
  earliest: string
}

function adjacencyOf(input: GenerationInput): Map<string, Set<string>> {
  const adjacency = new Map<string, Set<string>>()

  for (const record of input.records) {
    adjacency.set(recordRef(record), new Set())
  }

  for (const relation of input.relations) {
    const from = normaliseRef(relation.from)
    const to = normaliseRef(relation.to)

    if (from === to || !adjacency.has(from) || !adjacency.has(to)) {
      continue
    }

    adjacency.get(from)?.add(to)
    adjacency.get(to)?.add(from)
  }

  return adjacency
}

function earliestDate(records: OutputRecord[]): string {
  const dates = records
    .map(dateOf)
    .filter((value): value is string => value !== null)
    .sort()

  return dates[0] ?? '9999-12-31'
}

function chooseTitleRecord(records: OutputRecord[]): OutputRecord {
  const byDate = [...records].sort(byDateThenRef)
  const documents = byDate.filter((record) => record.type === 'document')

  if (documents.length > 0) {
    return documents[0]
  }

  const issues = byDate.filter((record) => record.type === 'issue')

  if (issues.length > 0) {
    return issues[0]
  }

  return byDate[0]
}

function buildThreads(input: GenerationInput): Thread[] {
  const adjacency = adjacencyOf(input)
  const byRef = recordMap(input.records)
  const seen = new Set<string>()
  const threads: Thread[] = []

  for (const ref of [...adjacency.keys()].sort()) {
    if (seen.has(ref)) {
      continue
    }

    // Connected component, walked deterministically.
    const component: string[] = []
    const stack = [ref]
    seen.add(ref)

    while (stack.length > 0) {
      const current = stack.pop() as string
      component.push(current)

      for (const neighbour of [...(adjacency.get(current) ?? [])].sort()) {
        if (!seen.has(neighbour)) {
          seen.add(neighbour)
          stack.push(neighbour)
        }
      }
    }

    if (component.length < 2) {
      continue
    }

    const records = component
      .map((item) => byRef.get(item))
      .filter((record): record is OutputRecord => record !== undefined)
      .sort(byDateThenRef)

    if (records.length < 2) {
      continue
    }

    const titleRecord = chooseTitleRecord(records)

    threads.push({
      records,
      titleRecord,
      title: titleRecord.title,
      openWork: records.some(isOpenWork),
      earliest: earliestDate(records),
    })
  }

  return threads.sort((a, b) => {
    if (a.records.length !== b.records.length) {
      return b.records.length - a.records.length
    }

    if (a.earliest !== b.earliest) {
      return a.earliest.localeCompare(b.earliest)
    }

    return recordRef(a.titleRecord).localeCompare(recordRef(b.titleRecord))
  })
}

function threadBrief(thread: Thread, input: GenerationInput): string[] {
  const refs = new Set(thread.records.map(recordRef))
  // Findings are rendered against every project record so an evidence ref that
  // sits outside the thread still resolves to its real type, date and excerpt.
  const byRef = recordMap(input.records)
  const findings = sortedFindings(
    input.reviewedFindings.filter((finding) =>
      findingRefs(finding).some((ref) => refs.has(ref)),
    ),
  )

  const lines: string[] = [
    `## ${thread.title}`,
    '',
    `Thread: ${thread.records.map((record) => `\`${recordRef(record)}\``).join(', ')}.`,
    '',
    `Status: ${thread.openWork ? 'Open work remains' : 'No open work recorded'}.`,
    '',
    '### Timeline',
    '',
    '| Date | Ref | Type | Title | Status | Owner |',
    '| --- | --- | --- | --- | --- | --- |',
    ...[...thread.records].sort(byDateThenRef).map(
      (record) =>
        `| ${formatOutputDate(record.occurred_at)} | \`${recordRef(record)}\` | ${
          RECORD_TYPE_LABEL[record.type]
        } | ${record.title} | ${statusText(record)} | ${ownerText(record)} |`,
    ),
    '',
    '### Reviewed findings',
    '',
  ]

  if (findings.length === 0) {
    lines.push('None')
  } else {
    findings.forEach((finding, index) => {
      if (index > 0) {
        lines.push('')
      }
      lines.push(...findingItemLines(finding, byRef))
    })
  }

  lines.push('', '### Open questions', '')

  const questions: string[] = []

  for (const finding of findings) {
    for (const question of finding.open_questions) {
      const text = question.trim()

      if (text) {
        questions.push(
          `- ${text} Not established in the records. ${ownersToAsk(
            finding,
            byRef,
          )} (${findingRefList(finding)}).`,
        )
      }
    }
  }

  lines.push(...(questions.length > 0 ? questions : ['None']))

  const threadDecisions = input.decisions.filter((decision) =>
    decision.sources.some((source) => refs.has(source.refId)),
  )

  lines.push('', '### Decisions', '')

  if (threadDecisions.length === 0) {
    lines.push('None')
  } else {
    for (const decision of threadDecisions) {
      lines.push(`- ${decision.title} (${decision.status})`)
    }
  }

  lines.push('', '### Thread records', '', ...recordsIndexTable(thread.records))

  return lines
}

/**
 * One document with one brief per work thread. A work thread is a connected
 * component of the relation graph with at least two records.
 */
export function buildFeatureBriefs(input: GenerationInput): GeneratedDocument {
  const records = sortedRecords(input.records)
  const findings = sortedFindings(input.reviewedFindings)
  const threads = buildThreads(input)
  const linkedRefs = new Set(threads.flatMap((thread) => thread.records.map(recordRef)))
  const unlinked = records.filter((record) => !linkedRefs.has(recordRef(record)))

  const lines: string[] = [
    `# Feature briefs: ${input.project.name}`,
    '',
    `Generated ${generatedDate(input)}.`,
    '',
    `Based on ${records.length} records and ${findings.length} reviewed findings.`,
    '',
    'Generated from reviewed findings only. Draft until approved.',
    '',
    section(
      'Work threads',
      threads.length > 0
        ? [`- ${threads.length} work threads, ordered by size then earliest date.`]
        : ['None'],
    ),
  ]

  for (const thread of threads) {
    lines.push('', ...threadBrief(thread, input))
  }

  lines.push('', '## Unlinked records', '')

  if (unlinked.length === 0) {
    lines.push('None')
  } else {
    for (const record of unlinked) {
      lines.push(
        `- \`${recordRef(record)}\` (${RECORD_TYPE_LABEL[record.type]}, ${formatOutputDate(
          record.occurred_at,
        )}, ${ownerText(record)}): ${record.title}`,
      )
    }
  }

  return {
    kind: 'feature_doc',
    title: `Feature briefs: ${input.project.name}`,
    markdown: `${lines.join('\n')}\n`,
    sourceHash: computeSourceHash(input),
    stats: {
      recordsUsed: records.length,
      findingsUsed: findings.length,
      accepted: findings.filter((finding) => finding.review_status === 'accepted').length,
      corrected: findings.filter((finding) => finding.review_status === 'corrected').length,
      pendingExcluded: input.pendingCount,
    },
    includedFindingIds: findings.map((finding) => finding.id).sort(),
  }
}
