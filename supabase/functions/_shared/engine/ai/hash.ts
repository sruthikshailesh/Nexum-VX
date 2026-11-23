import { cyrb53 } from '../hash.ts'

export function contentHash(record: { type: string; title: string; body: string | null }): string {
  return cyrb53(`${record.type}\n${record.title}\n${record.body ?? ''}`)
}