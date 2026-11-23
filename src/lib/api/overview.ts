import { countFindingsByState, type FindingsByState } from '@/lib/api/findings'
import { listRecords } from '@/lib/api/records'
import type { RecordType } from '@/types/database'
import type { RecordListItem } from '@/types/records'

export const LATEST_ACTIVITY_LIMIT = 8

export interface ProjectOverview {
  records: RecordListItem[]
  typeCounts: Record<RecordType, number>
  findings: FindingsByState
}

export function emptyTypeCounts(): Record<RecordType, number> {
  return {
    document: 0,
    meeting: 0,
    issue: 0,
    task: 0,
    pr: 0,
    commit: 0,
  }
}

export async function getProjectOverview(projectId: string): Promise<ProjectOverview> {
  const [recordPage, findings] = await Promise.all([
    listRecords(projectId, { pageSize: 500 }),
    countFindingsByState(projectId),
  ])

  const records = recordPage.items
  const typeCounts = emptyTypeCounts()

  for (const record of records) {
    typeCounts[record.type] += 1
  }

  return { records, typeCounts, findings }
}

export function latestActivity(records: RecordListItem[]): RecordListItem[] {
  return records.slice(0, LATEST_ACTIVITY_LIMIT)
}
