import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Braces, FileText, Table2, UploadCloud, X } from 'lucide-react'
import { DunkStage, type DunkPhase } from '@/components/nexum/DunkStage'
import { FilePreview } from '@/components/nexum/FilePreview'
import { RollingLoader } from '@/components/nexum/RollingLoader'
import { Badge, type BadgeVariant } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { useToast } from '@/hooks/useToast'
import { useUploadQueue, type UploadQueueItem, type UploadStatus } from '@/hooks/useUploadQueue'
import { beginActivity } from '@/lib/activity'
import { runAnalysis } from '@/lib/api/analysis'
import { getApiErrorMessage } from '@/lib/api/client'
import { importRecords } from '@/lib/api/ingest'
import { MAX_FILES_PER_BATCH } from '@/lib/ingest'
import { countLinks } from '@/lib/links'
import { extensionOf } from '@/lib/ingest/normalise'
import { formatBytes } from '@/lib/format'
import { cn } from '@/lib/utils'

const STATUS: Record<UploadStatus, { label: string; variant: BadgeVariant }> = {
  ready: { label: 'Ready', variant: 'neutral' },
  warning: { label: 'Has warnings', variant: 'partial' },
  error: { label: 'Error', variant: 'conflicting' },
  importing: { label: 'Importing', variant: 'primary' },
  imported: { label: 'Imported', variant: 'verified' },
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function BasketballIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      className={className}
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3v18M5.6 5.6c3.6 3 3.6 9.8 0 12.8M18.4 5.6c-3.6 3-3.6 9.8 0 12.8" />
    </svg>
  )
}

function FileTypeIcon({ fileName }: { fileName: string }) {
  const extension = extensionOf(fileName)
  const Icon = extension === '.json' ? Braces : extension === '.csv' ? Table2 : FileText

  return <Icon aria-hidden className="h-4 w-4 shrink-0 text-muted" />
}

function isImportable(item: UploadQueueItem): boolean {
  // Row-level errors (for example one unknown type) do not block the file: the
  // rows that mapped correctly are still worth importing.
  return item.parse.records.length > 0
}

interface UploadPanelProps {
  projectId: string
  /** Ref IDs already in the project, for the duplicate notice. */
  existingRefIds: Set<string>
  /** Called after each successful file, so cached project data can refresh. */
  onImported: () => void
  /** Focus and softly highlight the dropzone (used by /knowledge?upload=1). */
  highlight?: boolean
}

export function UploadPanel({ projectId, existingRefIds, onImported, highlight = false }: UploadPanelProps) {
  const { toast } = useToast()
  const reducedMotion = usePrefersReducedMotion()
  const { items, adding, addFiles, removeItem, clear, updateItem } = useUploadQueue()

  const inputRef = useRef<HTMLInputElement>(null)
  const dropzoneRef = useRef<HTMLDivElement>(null)
  const skipRef = useRef(false)
  const stopRef = useRef(false)

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [dragActive, setDragActive] = useState(false)
  const [running, setRunning] = useState(false)
  const [runPath, setRunPath] = useState<'plain' | 'dunk' | null>(null)
  const [dunkOpen, setDunkOpen] = useState(false)
  const [dunkPhase, setDunkPhase] = useState<DunkPhase>('idle')
  const [dunkFileId, setDunkFileId] = useState<string | null>(null)
  const [pop, setPop] = useState<string | null>(null)
  const [announce, setAnnounce] = useState('')

  const selected = items.find((item) => item.id === selectedId) ?? items[0] ?? null
  const importable = items.filter(isImportable)
  const dunkItem = items.find((item) => item.id === dunkFileId) ?? null
  const existingCount = selected
    ? selected.parse.records.filter((record) => existingRefIds.has(record.ref_id)).length
    : 0

  useEffect(() => {
    if (!highlight) {
      return
    }

    dropzoneRef.current?.focus()
    dropzoneRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [highlight])

  const openPicker = () => {
    inputRef.current?.click()
  }

  const handleFiles = async (files: File[]) => {
    if (files.length === 0) {
      return
    }

    const { added, overflow } = await addFiles(files)

    if (added.length > 0) {
      setSelectedId((current) => current ?? added[0].id)
      setAnnounce(`${added.length} ${added.length === 1 ? 'file' : 'files'} added to the queue.`)
    }

    if (overflow > 0) {
      toast({
        title: `Up to ${MAX_FILES_PER_BATCH} files per batch`,
        description: `${overflow} ${overflow === 1 ? 'file was' : 'files were'} ignored. Clear the queue to add more.`,
        variant: 'error',
      })
    }
  }

  const handleInput = (event: ChangeEvent<HTMLInputElement>) => {
    void handleFiles(Array.from(event.target.files ?? []))
    event.target.value = ''
  }

  const clearQueue = () => {
    clear()
    setSelectedId(null)
    setDunkOpen(false)
    setDunkFileId(null)
    setDunkPhase('idle')
    setPop(null)
    setAnnounce('Queue cleared.')
  }

  const viewRecords = () => {
    document.getElementById('knowledge-records')?.scrollIntoView({ behavior: 'smooth' })
  }

  const analyse = async () => {
    try {
      const result = await runAnalysis(projectId)
      toast({
        title: 'Analysis finished',
        description: `${result.counts.created} new, ${result.counts.updated} updated, ${result.counts.unchanged} unchanged findings.`,
      })
      onImported()
    } catch (error) {
      console.error('[analysis] run failed', error)
      toast({
        title: 'Analysis could not run',
        description: getApiErrorMessage(error),
        variant: 'error',
      })
    }
  }

  const runImport = async (mode: 'plain' | 'dunk') => {
    if (running || importable.length === 0) {
      return
    }

    skipRef.current = false
    stopRef.current = false
    setRunning(true)
    setRunPath(mode)

    if (mode === 'dunk') {
      setDunkOpen(true)
    }

    let filesImported = 0
    let created = 0
    let updated = 0
    let links = 0
    // Files with no usable records are reported as failed in the summary.
    let failed = items.filter((item) => item.parse.records.length === 0).length
    const total = importable.length
    const endActivity = beginActivity()

    for (let index = 0; index < total; index += 1) {
      if (stopRef.current) {
        break
      }

      const item = importable[index]
      setSelectedId(item.id)
      setDunkFileId(item.id)
      setDunkPhase('idle')
      setPop(null)
      setAnnounce(`Importing ${item.fileName}, file ${index + 1} of ${total}.`)

      if (mode === 'dunk' && !skipRef.current) {
        await delay(150)

        if (!skipRef.current) {
          setDunkPhase('flying')
          await delay(reducedMotion ? 260 : 950)
        }
      }

      if (mode === 'dunk' && !skipRef.current) {
        setDunkPhase('landed')
        setPop(`+${item.parse.records.length} records`)
      }

      updateItem(item.id, { status: 'importing', error: null })

      try {
        const result = await importRecords({
          projectId,
          fileName: item.fileName,
          mime: item.mime,
          sizeBytes: item.size,
          records: item.parse.records,
        })

        filesImported += 1
        created += result.created
        updated += result.updated
        links += countLinks(item.parse.records)
        updateItem(item.id, { status: 'imported', result, error: null })
        setAnnounce(`${item.fileName} imported: ${result.created} created, ${result.updated} updated.`)
        onImported()

        if (mode === 'dunk' && !skipRef.current) {
          await delay(400)
        }
      } catch (error) {
        failed += 1
        updateItem(item.id, { status: 'error', error: getApiErrorMessage(error) })
        setAnnounce(`${item.fileName} could not be imported.`)

        if (mode === 'dunk') {
          setPop(null)
          setDunkPhase('bounce')
          await delay(650)
        }
      }
    }

    endActivity()
    const cancelled = stopRef.current

    setPop(null)
    setDunkPhase('idle')
    setDunkFileId(null)
    setRunPath(null)
    setRunning(false)

    const summary = [
      `${filesImported} ${filesImported === 1 ? 'file' : 'files'} imported`,
      `${created} records created`,
      `${updated} updated`,
      `${links} ${links === 1 ? 'link' : 'links'} found`,
    ]

    if (failed > 0) {
      summary.push(`${failed} failed`)
    }

    if (cancelled) {
      summary.push('remaining files skipped')
    }

    const actions = [{ label: 'View records', onClick: viewRecords }]

    if (filesImported > 0) {
      actions.push({ label: 'Run analysis', onClick: () => void analyse() })
    }

    toast({
      title:
        failed > 0 && filesImported === 0
          ? 'Import failed'
          : cancelled
            ? 'Import cancelled'
            : 'Import finished',
      description: summary.join(', '),
      variant: failed > 0 && filesImported === 0 ? 'error' : 'default',
      actions,
    })
  }

  return (
    <div className="space-y-4">
      <div
        ref={dropzoneRef}
        role="button"
        tabIndex={0}
        aria-label="Upload files. Press Enter to browse, or drag files here."
        aria-describedby="upload-hint"
        onClick={openPicker}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            openPicker()
          }
        }}
        onDragOver={(event) => {
          event.preventDefault()
          setDragActive(true)
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(event) => {
          event.preventDefault()
          setDragActive(false)
          void handleFiles(Array.from(event.dataTransfer.files))
        }}
        className={cn(
          'cursor-pointer rounded-xl border border-dashed bg-surface p-6 text-center transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-primary',
          dragActive
            ? 'border-primary bg-surface-2 shadow-glow-primary'
            : highlight
              ? 'border-primary shadow-glow-primary'
              : 'border-border hover:border-primary',
        )}
      >
        <UploadCloud aria-hidden className="mx-auto h-6 w-6 text-primary" />
        <p className="mt-2 text-sm font-medium text-text">Drag and drop files here</p>
        <p id="upload-hint" className="mt-0.5 text-xs text-muted">
          Markdown, JSON or CSV · up to 2 MB each · {MAX_FILES_PER_BATCH} files per batch
        </p>
        <span className="mt-3 inline-flex h-8 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-text">
          {adding ? <RollingLoader className="text-xs" /> : 'Browse files'}
        </span>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".md,.markdown,.json,.csv"
          aria-label="Choose files to upload"
          tabIndex={-1}
          className="hidden"
          onChange={handleInput}
        />
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {announce}
      </p>

      {items.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div className="min-w-0 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-text">Queue ({items.length})</p>
              <Button
                variant="ghost"
                size="sm"
                disabled={running || items.length === 0}
                onClick={clearQueue}
              >
                Clear queue
              </Button>
            </div>

            <ul
              aria-label="Upload queue"
              className="divide-y divide-border rounded-xl border border-border bg-surface"
            >
              {items.map((item) => {
                const status = STATUS[item.status]
                const isSelected = selected?.id === item.id

                return (
                  <li
                    key={item.id}
                    className={cn(
                      'flex items-center gap-2 px-3 py-2.5',
                      isSelected && 'bg-surface-2',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      aria-pressed={isSelected}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <FileTypeIcon fileName={item.fileName} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm text-text">{item.fileName}</span>
                        <span className="block text-xs text-muted">
                          {formatBytes(item.size)} · {item.parse.records.length}{' '}
                          {item.parse.records.length === 1 ? 'record' : 'records'}
                          {item.parse.skipped > 0 && ` · ${item.parse.skipped} skipped`}
                          {item.result &&
                            ` · +${item.result.created} created, ${item.result.updated} updated`}
                        </span>
                        {item.error && (
                          <span className="block truncate text-xs text-evidence-conflicting">
                            {item.error}
                          </span>
                        )}
                      </span>
                    </button>

                    <Badge variant={status.variant}>{status.label}</Badge>

                    {item.status === 'importing' && <RollingLoader className="text-xs" />}

                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      disabled={running}
                      aria-label={`Remove ${item.fileName} from the queue`}
                      className="rounded p-1 text-muted transition-colors hover:bg-surface hover:text-text disabled:opacity-50"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </li>
                )
              })}
            </ul>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                onClick={() => void runImport('plain')}
                disabled={importable.length === 0 || running}
                loading={running && runPath === 'plain'}
              >
                Import
              </Button>
              <Button
                variant="secondary"
                onClick={() => void runImport('dunk')}
                disabled={importable.length === 0 || running}
              >
                <BasketballIcon className="h-4 w-4 text-text-faint" />
                Dunk it
              </Button>
              {running && runPath === 'dunk' && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    skipRef.current = true
                  }}
                >
                  Skip animation
                </Button>
              )}
              {running && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    stopRef.current = true
                    skipRef.current = true
                  }}
                >
                  Cancel remaining
                </Button>
              )}
            </div>

            <p className="text-xs text-muted">
              Import saves instantly. Dunk it shoots each file into the hoop first.
            </p>

            {dunkOpen && (
              <DunkStage
                fileName={dunkItem?.fileName ?? null}
                recordCount={dunkItem?.parse.records.length ?? 0}
                phase={dunkPhase}
                pop={pop}
                error={dunkItem?.error ?? null}
                reducedMotion={reducedMotion}
              />
            )}
          </div>

          <div className="min-w-0">
            {selected ? (
              <FilePreview
                fileName={selected.fileName}
                text={selected.text}
                parse={selected.parse}
                existingCount={existingCount}
              />
            ) : (
              <div className="rounded-xl border border-dashed border-border bg-surface px-6 py-10 text-center">
                <p className="text-sm text-muted">Select a file to preview it.</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
