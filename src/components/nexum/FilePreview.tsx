import { useMemo } from 'react'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { AlertTriangle, CircleAlert, FileText } from 'lucide-react'
import { readCsvPreview, type ParseResult } from '@/lib/ingest'
import { extensionOf } from '@/lib/ingest/normalise'
import { recordTypes } from '@/lib/record-types'
import { cn } from '@/lib/utils'
import type { Json, RecordType } from '@/types/database'

const MARKDOWN_COMPONENTS: Components = {
  h1: ({ children }) => <h1 className="mt-4 text-xl font-semibold text-text">{children}</h1>,
  h2: ({ children }) => <h2 className="mt-5 text-lg font-semibold text-text">{children}</h2>,
  h3: ({ children }) => <h3 className="mt-4 text-base font-semibold text-text">{children}</h3>,
  p: ({ children }) => <p className="mt-2 text-sm leading-relaxed text-muted">{children}</p>,
  ul: ({ children }) => (
    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-muted">{children}</ol>
  ),
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  strong: ({ children }) => <strong className="font-semibold text-text">{children}</strong>,
  blockquote: ({ children }) => (
    <blockquote className="mt-3 border-l-2 border-primary pl-3 text-sm italic text-muted">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-4 border-border" />,
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="text-primary underline underline-offset-2"
    >
      {children}
    </a>
  ),
  code: ({ className, children }) => (
    <code
      className={cn('rounded bg-surface-2 px-1 py-0.5 font-mono text-xs text-text-muted', className)}
    >
      {children}
    </code>
  ),
  pre: ({ children }) => (
    <pre className="mt-3 overflow-x-auto rounded-lg border border-border bg-bg p-3 font-mono text-xs text-text [&>code]:bg-transparent [&>code]:p-0 [&>code]:text-text">
      {children}
    </pre>
  ),
  table: ({ children }) => (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border-b border-border px-2 py-1.5 text-left text-xs font-medium uppercase tracking-wide text-muted">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border-b border-border px-2 py-1.5 text-text">{children}</td>
  ),
}

interface JsonTreeProps {
  label: string | null
  value: Json
  depth: number
}

function JsonTree({ label, value, depth }: JsonTreeProps) {
  if (Array.isArray(value)) {
    return (
      <details open={depth < 2} className="py-0.5">
        <summary className="cursor-pointer font-mono text-xs text-muted marker:text-primary">
          {label !== null && <span className="text-text">{label}</span>}
          <span className="ml-1 text-muted">[{value.length}]</span>
        </summary>
        <div className="ml-2 border-l border-border pl-3">
          {value.map((item, index) => (
            <JsonTree key={index} label={String(index)} value={item} depth={depth + 1} />
          ))}
        </div>
      </details>
    )
  }

  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value)

    return (
      <details open={depth < 2} className="py-0.5">
        <summary className="cursor-pointer font-mono text-xs text-muted marker:text-primary">
          {label !== null && <span className="text-text">{label}</span>}
          <span className="ml-1 text-muted">{`{${entries.length}}`}</span>
        </summary>
        <div className="ml-2 border-l border-border pl-3">
          {entries.map(([key, item]) => (
            <JsonTree key={key} label={key} value={item ?? null} depth={depth + 1} />
          ))}
        </div>
      </details>
    )
  }

  return (
    <div className="flex gap-1 py-0.5 font-mono text-xs">
      <span className="text-muted">{label ?? 'value'}:</span>
      <span
        className={cn(
          value === null && 'text-muted',
          typeof value === 'string' && 'text-text',
          typeof value === 'number' && 'text-text',
          typeof value === 'boolean' && 'text-primary',
        )}
      >
        {value === null ? 'null' : JSON.stringify(value)}
      </span>
    </div>
  )
}

interface FilePreviewProps {
  fileName: string
  text: string
  parse: ParseResult
  /** Parsed records whose ref ID already exists in this project. */
  existingCount: number
}

export function FilePreview({ fileName, text, parse, existingCount }: FilePreviewProps) {
  const extension = extensionOf(fileName)

  const jsonValue = useMemo<Json | null>(() => {
    if (extension !== '.json') {
      return null
    }

    try {
      return JSON.parse(text) as Json
    } catch {
      return null
    }
  }, [extension, text])

  const csv = useMemo(() => (extension === '.csv' ? readCsvPreview(text) : null), [extension, text])

  const markdown = useMemo(
    () =>
      extension === '.md' || extension === '.markdown' ? (
        <Markdown remarkPlugins={[remarkGfm]} components={MARKDOWN_COMPONENTS}>
          {text}
        </Markdown>
      ) : null,
    [extension, text],
  )

  const summary = useMemo(() => {
    const counts = new Map<RecordType, number>()

    for (const record of parse.records) {
      counts.set(record.type, (counts.get(record.type) ?? 0) + 1)
    }

    const types = [...counts.entries()]
      .map(
        ([type, count]) =>
          `${count} ${recordTypes[type].label.toLowerCase()}${count === 1 ? '' : 's'}`,
      )
      .join(', ')
    const recordsLabel = `${parse.records.length} record${parse.records.length === 1 ? '' : 's'}`
    const skippedLabel = `${parse.skipped} row${parse.skipped === 1 ? '' : 's'} skipped`
    const warningsLabel = `${parse.warnings.length} warning${parse.warnings.length === 1 ? '' : 's'}`

    return `${recordsLabel} detected${types ? ` (${types})` : ''} · ${skippedLabel} · ${warningsLabel}`
  }, [parse])

  return (
    <div className="flex min-h-0 flex-col rounded-xl border border-border bg-surface">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <FileText aria-hidden className="h-4 w-4 shrink-0 text-muted" />
          <p className="truncate text-sm font-medium text-text">{fileName}</p>
        </div>
        <span className="shrink-0 text-[10px] font-medium uppercase tracking-wider text-muted">
          Preview
        </span>
      </div>

      <div className="space-y-3 border-b border-border px-4 py-3">
        <p className="text-xs text-muted">{summary}</p>

        {existingCount > 0 && (
          <p className="rounded-lg border border-primary bg-surface-2 px-3 py-2 text-xs text-primary">
            {existingCount} {existingCount === 1 ? 'record' : 'records'} already exist in this
            project. Importing updates {existingCount === 1 ? 'it' : 'them'} instead of creating
            duplicates.
          </p>
        )}

        {parse.errors.length > 0 && (
          <ul className="space-y-1 rounded-lg border border-evidence-conflicting bg-surface-2 p-3 text-xs text-evidence-conflicting">
            {parse.errors.map((error) => (
              <li key={error} className="flex gap-1.5">
                <CircleAlert aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span className="font-mono leading-relaxed">{error}</span>
              </li>
            ))}
          </ul>
        )}

        {parse.warnings.length > 0 && (
          <ul className="space-y-1 rounded-lg border border-evidence-partial bg-surface-2 p-3 text-xs text-muted">
            {parse.warnings.map((warning) => (
              <li key={warning} className="flex gap-1.5">
                <AlertTriangle
                  aria-hidden
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-evidence-partial"
                />
                <span className="leading-relaxed">{warning}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="max-h-[420px] min-h-0 overflow-auto p-4">
        {markdown}

        {extension === '.json' &&
          (jsonValue !== null ? (
            <JsonTree label={null} value={jsonValue} depth={0} />
          ) : parse.errors.length > 0 ? (
            <p className="text-sm text-muted">
              JSON cannot be displayed until the syntax error above is fixed.
            </p>
          ) : null)}

        {csv && (
          <div className="space-y-2">
            {csv.headers.length === 0 ? (
              <p className="text-sm text-muted">No rows to preview.</p>
            ) : (
              <>
                <div className="overflow-x-auto rounded-lg border border-border">
                  <table className="w-full min-w-max border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-border bg-surface-2">
                        {csv.headers.map((header, index) => (
                          <th
                            key={`${header}-${index}`}
                            className="whitespace-nowrap px-3 py-2 text-left font-medium uppercase tracking-wide text-muted"
                          >
                            {header}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {csv.rows.slice(0, 50).map((row, rowIndex) => (
                        <tr key={rowIndex} className="border-b border-border last:border-0">
                          {csv.headers.map((_, cellIndex) => (
                            <td
                              key={cellIndex}
                              className="max-w-[280px] truncate px-3 py-1.5 text-text"
                            >
                              {row[cellIndex] ?? ''}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-muted">
                  Showing {Math.min(50, csv.total)} of {csv.total} rows
                </p>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
