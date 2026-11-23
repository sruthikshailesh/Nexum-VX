import { useMemo, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ChevronsUpDown, Rows2, Rows4 } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface DataTableColumn<T> {
  key: string
  header: string
  render: (row: T) => ReactNode
  /** Enables sorting on this column. */
  sortValue?: (row: T) => string | number
  /** Native tooltip for a truncated cell. */
  cellTitle?: (row: T) => string
  align?: 'left' | 'right'
  className?: string
}

interface DataTableProps<T> {
  columns: DataTableColumn<T>[]
  rows: T[]
  getRowId: (row: T) => string
  selectedId?: string | null
  onRowClick?: (row: T) => void
  densityKey?: string
  empty?: ReactNode
  ariaLabel: string
  className?: string
}

type Density = 'comfortable' | 'compact'
type SortState = { key: string; direction: 'asc' | 'desc' } | null

const DENSITY_KEY = 'nexum.tableDensity'

function readDensity(key: string): Density {
  try {
    return window.localStorage.getItem(key) === 'compact' ? 'compact' : 'comfortable'
  } catch {
    return 'comfortable'
  }
}

export function DataTable<T>({
  columns,
  rows,
  getRowId,
  selectedId = null,
  onRowClick,
  densityKey = DENSITY_KEY,
  empty,
  ariaLabel,
  className,
}: DataTableProps<T>) {
  const [sort, setSort] = useState<SortState>(null)
  const [density, setDensity] = useState<Density>(() => readDensity(densityKey))

  const toggleDensity = () => {
    setDensity((current) => {
      const next: Density = current === 'comfortable' ? 'compact' : 'comfortable'
      try {
        window.localStorage.setItem(densityKey, next)
      } catch {
        // ignore quota / privacy mode
      }
      return next
    })
  }

  const sortedRows = useMemo(() => {
    if (!sort) return rows
    const column = columns.find((item) => item.key === sort.key)
    if (!column?.sortValue) return rows

    return [...rows].sort((a, b) => {
      const left = column.sortValue?.(a)
      const right = column.sortValue?.(b)
      if (left === undefined || right === undefined) return 0

      const result =
        typeof left === 'number' && typeof right === 'number'
          ? left - right
          : String(left).localeCompare(String(right), undefined, { sensitivity: 'base' })

      return sort.direction === 'asc' ? result : -result
    })
  }, [rows, sort, columns])

  const rowPadding = density === 'compact' ? 'h-8 py-0' : 'h-11 py-0'

  return (
    <div className={cn('overflow-hidden rounded-lg border border-border bg-surface', className)}>
      <div className="flex items-center justify-end border-b border-border px-2 py-1.5">
        <button
          type="button"
          onClick={toggleDensity}
          aria-label={density === 'comfortable' ? 'Use compact rows' : 'Use comfortable rows'}
          className="inline-flex items-center gap-1.5 rounded-sm px-2 py-1 text-small text-text-faint transition-colors duration-120 hover:bg-surface-2 hover:text-text"
        >
          {density === 'comfortable' ? (
            <Rows4 aria-hidden className="h-3.5 w-3.5" />
          ) : (
            <Rows2 aria-hidden className="h-3.5 w-3.5" />
          )}
          {density === 'comfortable' ? 'Comfortable' : 'Compact'}
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">{ariaLabel}</caption>
          <thead className="sticky top-0 z-sticky bg-surface-2">
            <tr>
              {columns.map((column) => {
                const active = sort?.key === column.key
                return (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={
                      active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : undefined
                    }
                    className={cn(
                      'whitespace-nowrap border-b border-border px-3 py-2 text-small font-medium text-text-muted',
                      column.align === 'right' && 'text-right',
                    )}
                  >
                    {column.sortValue ? (
                      <button
                        type="button"
                        onClick={() =>
                          setSort((current) =>
                            current?.key === column.key
                              ? {
                                  key: column.key,
                                  direction: current.direction === 'asc' ? 'desc' : 'asc',
                                }
                              : { key: column.key, direction: 'asc' },
                          )
                        }
                        className={cn(
                          'inline-flex items-center gap-1 transition-colors duration-120 hover:text-text',
                          column.align === 'right' && 'flex-row-reverse',
                        )}
                      >
                        {column.header}
                        {active ? (
                          sort.direction === 'asc' ? (
                            <ArrowUp aria-hidden className="h-3 w-3" />
                          ) : (
                            <ArrowDown aria-hidden className="h-3 w-3" />
                          )
                        ) : (
                          <ChevronsUpDown aria-hidden className="h-3 w-3 opacity-50" />
                        )}
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {sortedRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-3 py-10 text-center text-text-muted">
                  {empty ?? 'Nothing to show'}
                </td>
              </tr>
            ) : (
              sortedRows.map((row) => {
                const id = getRowId(row)
                const selected = id === selectedId
                return (
                  <tr
                    key={id}
                    aria-selected={selected}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={cn(
                      'group transition-colors duration-120',
                      onRowClick && 'cursor-pointer',
                      selected ? 'bg-primary-soft' : 'hover:bg-surface-2',
                    )}
                  >
                    {columns.map((column, index) => {
                      const title = column.cellTitle?.(row)
                      return (
                        <td
                          key={column.key}
                          title={title}
                          className={cn(
                            'relative border-b border-border px-3 align-middle text-text',
                            rowPadding,
                            column.align === 'right' && 'text-right tabular',
                            column.className,
                          )}
                        >
                          {selected && index === 0 && (
                            <span
                              aria-hidden
                              className="absolute inset-y-0 left-0 w-0.5 bg-gold"
                            />
                          )}
                          <div className="max-w-[28rem] truncate">{column.render(row)}</div>
                        </td>
                      )
                    })}
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
