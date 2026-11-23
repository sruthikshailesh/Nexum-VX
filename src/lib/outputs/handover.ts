import type { GenerationInput, GeneratedDocument } from './types'
import {
  RECORD_TYPE_LABEL,
  RECORD_TYPE_PLURAL,
  bulletsOrNone,
  byDateThenRef,
  computeSourceHash,
  dateRange,
  formatOutputDate,
  generatedDate,
  isOpenWork,
  blockedByRefs,
  findingsByState,
  findingItemLines,
  findingRefList,
  findingRefs,
  ownerText,
  ownersOf,
  ownersToAsk,
  recordMap,
  recordRef,
  recordsIndexTable,
  section,
  sortedFindings,
  sortedRecords,
  statusText,
  typeCounts,
} from './shared'

/**
 * Developer handover: a fixed sequence of sections built from records and
 * reviewed findings. Empty sections print "None" so the structure is stable.
 */
export function buildHandover(input: GenerationInput): GeneratedDocument {
  const records = sortedRecords(input.records)
  const recordsByRef = recordMap(records)
  const findings = sortedFindings(input.reviewedFindings)

  const lines: string[] = [
    `# Developer handover: ${input.project.name}`,
    '',
    `Generated ${generatedDate(input)}.`,
    '',
    `Based on ${records.length} records and ${findings.length} reviewed findings.`,
    '',
    'Generated from reviewed findings only. Draft until approved.',
  ]

  // 2. Snapshot -------------------------------------------------------------
  const owners = ownersOf(records)
  const snapshot = [
    `- Records: ${records.length}`,
    `- Record types: ${typeCounts(records)
      .map((entry) => `${RECORD_TYPE_PLURAL[entry.type]} ${entry.count}`)
      .join(', ') || 'No records'}`,
    `- Date range: ${dateRange(records)}`,
    `- Owners: ${
      owners.length > 0
        ? owners
            .map(
              (entry) =>
                `${entry.owner} (${entry.count} ${entry.count === 1 ? 'record' : 'records'})`,
            )
            .join(', ')
        : 'No owners recorded'
    }`,
    `- Reviewed findings: ${findings.length} (${findings.filter((finding) => finding.review_status === 'accepted').length} accepted, ${
      findings.filter((finding) => finding.review_status === 'corrected').length
    } corrected)`,
  ]

  lines.push('', section('Snapshot', snapshot))

  // Decisions ---------------------------------------------------------------
  const acceptedDecided = input.decisions.filter(
    (decision) => decision.status === 'accepted' && decision.kind === 'decided',
  )
  const openDecisions = input.decisions.filter((decision) => decision.kind === 'open')
  const supersededDecisions = input.decisions.filter(
    (decision) => decision.status === 'superseded',
  )

  const decisionLines: string[] = []

  for (const decision of acceptedDecided) {
    decisionLines.push(`### ${decision.title}`)
    if (decision.decidedAt) {
      decisionLines.push(`Decided ${formatOutputDate(decision.decidedAt)}.`)
    }
    if (decision.owner) {
      decisionLines.push(`Recorded by ${decision.owner}.`)
    }
    for (const source of decision.sources) {
      if (source.excerpt?.trim()) {
        decisionLines.push(`> ${source.excerpt.trim()} (${source.refId})`)
      } else {
        decisionLines.push(`(${source.refId})`)
      }
    }
    decisionLines.push(
      decision.rationale?.trim()
        ? `Rationale: ${decision.rationale.trim()}`
        : 'Rationale: not recorded in the records',
    )
    if (decision.implementation.length > 0) {
      decisionLines.push(
        `Merged code recorded: ${decision.implementation.map((item) => item.refId).join(', ')}`,
      )
    }
    decisionLines.push('Note: merged code is not evidence of deployment.')
    if (decision.relatedFindingTitles.length > 0) {
      decisionLines.push(`Related findings: ${decision.relatedFindingTitles.join(', ')}`)
    }
    decisionLines.push('')
  }

  if (openDecisions.length > 0) {
    decisionLines.push('Open questions:')
    for (const decision of openDecisions) {
      decisionLines.push(
        `- ${decision.title}: Not decided in the records. Ask ${decision.owner ?? 'a project owner'}.`,
      )
    }
    decisionLines.push('')
  }

  if (supersededDecisions.length > 0) {
    decisionLines.push('Superseded:')
    for (const decision of supersededDecisions) {
      decisionLines.push(
        `- ${decision.title} (replaced by ${decision.supersededByTitle ?? 'another decision'}).`,
      )
    }
    decisionLines.push('')
  }

  while (decisionLines.length > 0 && decisionLines[decisionLines.length - 1] === '') {
    decisionLines.pop()
  }

  if (decisionLines.length === 0) {
    decisionLines.push('None')
  }

  lines.push('', section('Decisions', decisionLines))

  // 3. Needs attention ------------------------------------------------------
  const conflicts = findingsByState(findings, 'conflicting')
  const attention =
    conflicts.length > 0
      ? conflicts.flatMap((finding, index) => [
          ...(index > 0 ? [''] : []),
          ...findingItemLines(finding, recordsByRef),
        ])
      : ['None']

  lines.push('', section('Needs attention', attention))

  // 4. In progress ----------------------------------------------------------
  const partial = findingsByState(findings, 'partial')
  const inProgress =
    partial.length > 0
      ? partial.flatMap((finding, index) => [
          ...(index > 0 ? [''] : []),
          ...findingItemLines(finding, recordsByRef),
        ])
      : ['None']

  lines.push('', section('In progress', inProgress))

  // 5. Unknown and open questions ------------------------------------------
  const unknown = findingsByState(findings, 'unknown')
  const unknownLines: string[] = []

  for (const finding of unknown) {
    unknownLines.push(...findingItemLines(finding, recordsByRef))
    unknownLines.push(
      '',
      'Not established in the records.',
      `${ownersToAsk(finding, recordsByRef)} (${findingRefList(finding)})`,
    )
  }

  const questions: string[] = []

  for (const finding of findings) {
    for (const question of finding.open_questions) {
      const text = question.trim()

      if (!text) {
        continue
      }

      const refs = findingRefList(finding)
      const owners = [
        ...new Set(
          findingRefs(finding)
            .map((ref) => recordsByRef.get(ref)?.owner?.trim())
            .filter((owner): owner is string => Boolean(owner)),
        ),
      ]

      questions.push(
        `- ${text} Not established in the records. ${
          owners.length > 0 ? `Ask ${owners.join(', ')}` : 'Ask a project owner'
        }${refs ? ` (${refs})` : ''}.`,
      )
    }
  }

  if (unknownLines.length === 0 && questions.length === 0) {
    unknownLines.push('None')
  } else if (questions.length > 0) {
    unknownLines.push('', 'Open questions:', ...bulletsOrNone(questions))
  }

  lines.push('', section('Unknown and open questions', unknownLines))

  // 6. Verified -------------------------------------------------------------
  const verified = findingsByState(findings, 'verified')
  const verifiedLines =
    verified.length > 0
      ? verified.flatMap((finding) => {
          const item = [
            `- ${findingRefList(finding)}: ${
              finding.effective_summary?.trim() || 'Not established in the records'
            }`,
          ]

          for (const caveat of finding.caveats) {
            const text = caveat.trim()

            if (text) {
              item.push(`  - Caveat (${findingRefList(finding)}): ${text}`)
            }
          }

          return item
        })
      : ['None']

  lines.push('', section('Verified', verifiedLines))

  // 7. Open work ------------------------------------------------------------
  const openWork = records.filter(isOpenWork).sort(byDateThenRef)
  const openWorkLines =
    openWork.length > 0
      ? openWork.map((record) => {
          const blocked = blockedByRefs(record)
          const blockedText =
            blocked.length > 0
              ? ` (blocked by ${blocked.map((ref) => `\`${ref}\``).join(', ')})`
              : ''

          return `- \`${recordRef(record)}\` (${RECORD_TYPE_LABEL[record.type]}, ${statusText(
            record,
          )}, ${formatOutputDate(record.occurred_at)}, ${ownerText(
            record,
          )}): ${record.title}${blockedText}`
        })
      : ['None']

  lines.push('', section('Open work', openWorkLines))

  // 8. Evidence index -------------------------------------------------------
  lines.push('', section('Evidence index', recordsIndexTable(records)))

  return {
    kind: 'handover',
    title: `Developer handover: ${input.project.name}`,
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
