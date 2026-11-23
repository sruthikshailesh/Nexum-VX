import { useMemo, useState } from 'react'
import { NotebookText, Search } from 'lucide-react'
import { RecordChip } from '@/components/nexum/RecordChip'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { formatDate } from '@/lib/format'
import { recordTypeOrder, recordTypes } from '@/lib/record-types'
import { cn } from '@/lib/utils'
import type { RecordType } from '@/types/database'
import type { RecordListItem } from '@/types/records'

const PAGE_SIZE = 100

interface RecordTableProps {
  records: RecordListItem[]
  /** Source ID -> display name (file name for uploads, source name otherwise). */
  sourceNames: Map<string, string>
  onOpen: (refId: string) => void
}

export function RecordTable({ records, sourceNames, onOpen }: RecordTableProps) {
  const [type, setType] = useState<'all' | RecordType>('all')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()

    return records
      .filter((record) => {
        const matchesType = type === 'all' || record.type === type
        const matchesQuery =
          term === '' ||
          record.refId.toLowerCase().includes(term) ||
          record.title.toLowerCase().includes(term)

        return matchesType && matchesQuery
      })
      .sort((a, b) => (b.occurredAt ?? '').localeCompare(a.occurredAt ?? ''))
  }, [records, type, query])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount - 1)
  const start = currentPage * PAGE_SIZE
  const visible = filtered.slice(start, start + PAGE_SIZE)

  if (records.length === 0) {
    return (
      <EmptyState
        icon={NotebookText}
        illustration="records"
        title="No records yet"
        description="Upload files to begin."
      />
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-text">Records</h2>
          <p className="text-sm text-muted">
            {records.length} {records.length === 1 ? 'record' : 'records'} in this project
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              aria-hidden
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setPage(0)
              }}
              aria-label="Search records by reference or title"
              placeholder="Search ref or title"
              className="h-9 w-52 rounded-lg border border-border-field bg-bg pl-8 pr-3 text-sm text-text placeholder:text-muted focus:border-primary focus:outline-none"
            />
          </div>

          <select
            value={type}
            onChange={(event) => {
              setType(event.target.value as 'all' | RecordType)
              setPage(0)
            }}
            aria-label="Filter records by type"
            className="h-9 rounded-lg border border-border-field bg-bg px-2.5 text-sm text-text focus:border-primary focus:outline-none"
          >
            <option value="all">All types</option>
            {recordTypeOrder.map((recordType) => (
              <option key={recordType} value={recordType}>
                {recordTypes[recordType].label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface px-6 py-10 text-center">
          <p className="text-sm text-muted">No records match these filters.</p>
          <Button
            variant="ghost"
            size="sm"
            className="mt-2"
            onClick={() => {
              setType('all')
              setQuery('')
              setPage(0)
            }}
          >
            Clear filters
          </Button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full min-w-[760px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-border text-micro uppercase tracking-wider text-muted">
                <th className="px-4 py-2 text-left font-medium">Ref</th>
                <th className="px-4 py-2 text-left font-medium">Type</th>
                <th className="px-4 py-2 text-left font-medium">Title</th>
                <th className="px-4 py-2 text-left font-medium">Status</th>
                <th className="px-4 py-2 text-left font-medium">Owner</th>
                <th className="px-4 py-2 text-left font-medium">Date</th>
                <th className="px-4 py-2 text-left font-medium">Source</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((record) => (
                <tr
                  key={record.id}
                  onClick={() => onOpen(record.refId)}
                  className="cursor-pointer border-b border-border/60 last:border-0 hover:bg-surface-2"
                >
                  <td className="whitespace-nowrap px-4 py-2.5">
                    <RecordChip refId={record.refId} onOpen={onOpen} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5">
                    <span
                      className={cn(
                        'inline-flex items-center rounded-full border px-2 py-0.5 text-xs',
                        recordTypes[record.type].chipClassName,
                      )}
                    >
                      {recordTypes[record.type].label}
                    </span>
                  </td>
                  <td className="max-w-[320px] px-4 py-2.5">
                    <span className="block truncate text-text">{record.title}</span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-xs text-muted">
                    {record.status ?? '—'}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-xs text-muted">
                    {record.owner ?? '—'}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-xs text-muted">
                    {record.occurredAt ? formatDate(record.occurredAt) : '—'}
                  </td>
                  <td className="max-w-[180px] px-4 py-2.5">
                    <span className="block truncate font-mono text-xs text-muted">
                      {record.sourceId ? (sourceNames.get(record.sourceId) ?? '—') : '—'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {filtered.length > PAGE_SIZE && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs text-muted">
              <span>
                Showing {start + 1}–{Math.min(start + PAGE_SIZE, filtered.length)} of{' '}
                {filtered.length}
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={currentPage === 0}
                  onClick={() => setPage(Math.max(0, currentPage - 1))}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={currentPage >= pageCount - 1}
                  onClick={() => setPage(currentPage + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
