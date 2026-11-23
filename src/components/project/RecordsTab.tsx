import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Rows3, Rows4, Search, X } from 'lucide-react'
import { SourcesPanel } from '@/components/project/SourcesPanel'
import { RecordChip } from '@/components/nexum/RecordChip'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { Skeleton } from '@/components/ui/Skeleton'
import { useCachedResource } from '@/hooks/useCachedResource'
import { cacheKeys } from '@/lib/api/cache'
import { listRecordFindingStates } from '@/lib/api/analysis'
import { listRecords, type RecordPage, type RecordSort } from '@/lib/api/records'
import { listSources } from '@/lib/api/sources'
import { evidenceStates } from '@/lib/evidence'
import { formatDate } from '@/lib/format'
import { readDensity, writeDensity, type RecordDensity } from '@/lib/projectPrefs'
import { recordTypeOrder, recordTypes } from '@/lib/record-types'
import { cn } from '@/lib/utils'
import type { EvidenceState, RecordType, SourceRow } from '@/types/database'

const PAGE_SIZE = 50

const SORT_OPTIONS: { value: RecordSort; label: string }[] = [
  { value: 'date_desc', label: 'Newest first' },
  { value: 'date_asc', label: 'Oldest first' },
  { value: 'ref_id', label: 'Reference' },
  { value: 'type', label: 'Type' },
]

interface RecordsTabProps {
  projectId: string
  initialType: RecordType | null
  typeCounts: Record<RecordType, number> | null
  onOpenRef: (refId: string) => void
  onDataChanged: () => void
}

export function RecordsTab({
  projectId,
  initialType,
  typeCounts,
  onOpenRef,
  onDataChanged,
}: RecordsTabProps) {
  const navigate = useNavigate()

  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [types, setTypes] = useState<RecordType[]>(initialType ? [initialType] : [])
  const [sourceId, setSourceId] = useState('')
  const [sort, setSort] = useState<RecordSort>('date_desc')
  const [page, setPage] = useState(0)
  const [density, setDensity] = useState<RecordDensity>(readDensity)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(0)
    }, 250)

    return () => window.clearTimeout(timer)
  }, [searchInput])

  const loadSources = useCallback(() => listSources(projectId), [projectId])
  const sourcesResource = useCachedResource<SourceRow[]>(
    cacheKeys.sources(projectId),
    loadSources,
    'Sources',
  )

  const loadStates = useCallback(() => listRecordFindingStates(projectId), [projectId])
  const statesResource = useCachedResource<Record<string, EvidenceState>>(
    cacheKeys.findingStates(projectId),
    loadStates,
    'Record evidence',
  )

  const filterKey = `${search}|${[...types].sort().join(',')}|${sourceId}|${sort}|${page}`
  const loadRecords = useCallback(
    () =>
      listRecords(projectId, {
        search,
        types,
        sourceId: sourceId || null,
        sort,
        page,
        pageSize: PAGE_SIZE,
      }),
    [projectId, search, types, sourceId, sort, page],
  )
  const recordsResource = useCachedResource<RecordPage>(
    cacheKeys.records(projectId, filterKey),
    loadRecords,
    'Records',
  )

  const records = recordsResource.data?.items ?? []
  const total = recordsResource.data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount - 1)
  const from = total === 0 ? 0 : currentPage * PAGE_SIZE + 1
  const to = Math.min((currentPage + 1) * PAGE_SIZE, total)
  const filtersActive = search.length > 0 || types.length > 0 || sourceId.length > 0

  const toggleType = (type: RecordType) => {
    setTypes((current) =>
      current.includes(type) ? current.filter((item) => item !== type) : [...current, type],
    )
    setPage(0)
  }

  const clearFilters = () => {
    setSearchInput('')
    setSearch('')
    setTypes([])
    setSourceId('')
    setPage(0)
  }

  const changeDensity = (next: RecordDensity) => {
    setDensity(next)
    writeDensity(next)
  }

  const addRecords = () => {
    navigate('/knowledge?upload=1')
  }

  const sourceNames = new Map<string, string>(
    (sourcesResource.data ?? []).map((source) => [source.id, source.file_name ?? source.name]),
  )
  const findingStates = statesResource.data ?? {}
  const hasFindingStates = Object.keys(findingStates).length > 0
  const cellPadding = density === 'compact' ? 'px-3 py-1.5' : 'px-3 py-2.5'

  return (
    <div className="space-y-5">
      <SourcesPanel
        projectId={projectId}
        sources={sourcesResource.data ?? []}
        loading={sourcesResource.loading}
        error={sourcesResource.error}
        onRetry={sourcesResource.refresh}
        onChanged={onDataChanged}
      />

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 sm:max-w-xs">
            <Search
              aria-hidden
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              aria-label="Search records by reference or title"
              placeholder="Search ref or title"
              className="h-9 w-full rounded-lg border border-border bg-bg pl-8 pr-8 text-sm text-text placeholder:text-muted focus:border-primary focus:outline-none"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted hover:text-text"
              >
                <X aria-hidden className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            value={sourceId}
            onChange={(event) => {
              setSourceId(event.target.value)
              setPage(0)
            }}
            aria-label="Filter records by source"
            className="h-9 max-w-[12rem] rounded-lg border border-border bg-bg px-2.5 text-sm text-text focus:border-primary focus:outline-none"
          >
            <option value="">All sources</option>
            {(sourcesResource.data ?? []).map((source) => (
              <option key={source.id} value={source.id}>
                {source.file_name ?? source.name}
              </option>
            ))}
          </select>

          <select
            value={sort}
            onChange={(event) => {
              setSort(event.target.value as RecordSort)
              setPage(0)
            }}
            aria-label="Sort records"
            className="h-9 rounded-lg border border-border bg-bg px-2.5 text-sm text-text focus:border-primary focus:outline-none"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <div
            role="group"
            aria-label="Row density"
            className="flex h-9 items-center rounded-lg border border-border bg-bg p-0.5"
          >
            {(['comfortable', 'compact'] as const).map((value) => {
              const Icon = value === 'compact' ? Rows4 : Rows3
              const pressed = density === value

              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={pressed}
                  aria-label={`${value} density`}
                  title={`${value === 'compact' ? 'Compact' : 'Comfortable'} density`}
                  onClick={() => changeDensity(value)}
                  className={cn(
                    'inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs transition-colors',
                    pressed ? 'bg-surface-2 text-primary' : 'text-muted hover:text-text',
                  )}
                >
                  <Icon aria-hidden className="h-3.5 w-3.5" />
                </button>
              )
            })}
          </div>

          <Button variant="secondary" size="md" onClick={addRecords} className="ml-auto">
            <Plus aria-hidden className="h-4 w-4" />
            Add records
          </Button>
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by record type">
          <button
            type="button"
            aria-pressed={types.length === 0}
            onClick={() => {
              setTypes([])
              setPage(0)
            }}
            className={cn(
              'rounded-full border px-2.5 py-1 text-xs transition-colors',
              types.length === 0
                ? 'border-primary-border bg-primary-soft text-primary'
                : 'border-border text-muted hover:text-text',
            )}
          >
            All types
          </button>
          {recordTypeOrder.map((type) => {
            const selected = types.includes(type)
            const Icon = recordTypes[type].icon

            return (
              <button
                key={type}
                type="button"
                aria-pressed={selected}
                onClick={() => toggleType(type)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors',
                  selected
                    ? 'border-primary-border bg-primary-soft text-primary'
                    : 'border-border text-muted hover:text-text',
                )}
              >
                <Icon aria-hidden className="h-3 w-3" />
                {recordTypes[type].label}
                <span className="tabular-nums text-[10px]">
                  {typeCounts ? typeCounts[type] : ''}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {recordsResource.error ? (
        <ErrorState
          title="Records could not be loaded"
          message={recordsResource.error}
          onRetry={recordsResource.refresh}
        />
      ) : recordsResource.loading ? (
        <div className="space-y-2 rounded-xl border border-border bg-surface p-4">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-8" />
          ))}
        </div>
      ) : total === 0 ? (
        filtersActive ? (
          <EmptyState
            illustration="search"
            title="No records match"
            description="Try a different search, type or source."
            action={
              <Button variant="secondary" size="sm" onClick={clearFilters}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <EmptyState
            illustration="records"
            title="No records yet"
            description="Add files or load the demo."
            action={
              <Button variant="secondary" size="sm" onClick={addRecords}>
                Add records
              </Button>
            }
          />
        )
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-surface">
          <div className="max-h-[70vh] overflow-auto">
            <table className="w-full min-w-[760px] border-collapse text-sm" aria-label="Project records">
              <thead className="sticky top-0 z-sticky bg-surface">
                <tr className="border-b border-border text-[10px] uppercase tracking-wider text-muted">
                  <th scope="col" className={cn(cellPadding, 'text-left font-medium')}>
                    Ref
                  </th>
                  <th scope="col" className={cn(cellPadding, 'text-left font-medium')}>
                    Type
                  </th>
                  <th scope="col" className={cn(cellPadding, 'text-left font-medium')}>
                    Title
                  </th>
                  <th scope="col" className={cn(cellPadding, 'text-left font-medium')}>
                    Status
                  </th>
                  <th scope="col" className={cn(cellPadding, 'text-left font-medium')}>
                    Owner
                  </th>
                  <th scope="col" className={cn(cellPadding, 'text-left font-medium')}>
                    Date
                  </th>
                  <th scope="col" className={cn(cellPadding, 'text-left font-medium')}>
                    Source
                  </th>
                </tr>
              </thead>
              <tbody>
                {records.map((record) => {
                  const state = findingStates[record.refId]

                  return (
                    <tr
                      key={record.id}
                      tabIndex={0}
                      aria-label={`Open ${record.refId}: ${record.title}`}
                      onClick={() => onOpenRef(record.refId)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          onOpenRef(record.refId)
                        }
                      }}
                      className="cursor-pointer border-b border-border/60 last:border-0 hover:bg-surface-2 focus-visible:bg-surface-2"
                    >
                      <td className={cn(cellPadding, 'whitespace-nowrap')}>
                        <RecordChip refId={record.refId} />
                      </td>
                      <td className={cn(cellPadding, 'whitespace-nowrap')}>
                        <span
                          className={cn(
                            'inline-flex items-center rounded-full border px-2 py-0.5 text-xs',
                            recordTypes[record.type].chipClassName,
                          )}
                        >
                          {recordTypes[record.type].label}
                        </span>
                      </td>
                      <td className={cn(cellPadding, 'max-w-[360px]')}>
                        <span className="flex items-center gap-2">
                          {hasFindingStates && (
                            <span
                              aria-hidden
                              title={
                                state
                                  ? `Worst open finding: ${evidenceStates[state].label}`
                                  : 'No open findings'
                              }
                              className={cn(
                                'h-1.5 w-1.5 shrink-0 rounded-full',
                                state ? evidenceStates[state].dotClassName : 'bg-border',
                              )}
                            />
                          )}
                          <span className="truncate text-text">{record.title}</span>
                        </span>
                      </td>
                      <td className={cn(cellPadding, 'whitespace-nowrap text-xs text-muted')}>
                        {record.status ?? '—'}
                      </td>
                      <td className={cn(cellPadding, 'whitespace-nowrap text-xs text-muted')}>
                        {record.owner ?? '—'}
                      </td>
                      <td className={cn(cellPadding, 'whitespace-nowrap text-xs text-muted')}>
                        {record.occurredAt ? formatDate(record.occurredAt) : '—'}
                      </td>
                      <td className={cn(cellPadding, 'max-w-[180px]')}>
                        <span className="block truncate font-mono text-xs text-muted">
                          {record.sourceId ? (sourceNames.get(record.sourceId) ?? '—') : '—'}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs text-muted">
            <span className="tabular-nums">
              Showing {from} to {to} of {total}
            </span>
            <div className="flex items-center gap-2">
              <span className="hidden sm:inline">
                Page {currentPage + 1} of {pageCount}
              </span>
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
        </div>
      )}

      {filtersActive && total > 0 && (
        <p className="text-xs text-muted">
          Filters apply to the whole project.{' '}
          <button
            type="button"
            onClick={clearFilters}
            className="font-medium text-primary transition-colors hover:text-primary-hover"
          >
            Clear filters
          </button>
        </p>
      )}

      <div className="sr-only" role="status" aria-live="polite">
        {recordsResource.loading ? 'Loading records' : `${total} records loaded`}
      </div>
    </div>
  )
}
