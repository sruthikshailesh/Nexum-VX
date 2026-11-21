import { useRef, useState, type ChangeEvent } from 'react'
import { Braces, FileText, SkipForward, Table2, UploadCloud, X } from 'lucide-react'
import { DunkStage, type DunkPhase } from '@/components/nexum/DunkStage'
import { FilePreview } from '@/components/nexum/FilePreview'
import { RollingLoader } from '@/components/nexum/RollingLoader'
import { Badge, type BadgeVariant } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { useToast } from '@/hooks/useToast'
import { useUploadQueue, type UploadQueueItem, type UploadStatus } from '@/hooks/useUploadQueue'
import { getApiErrorMessage } from '@/lib/api/client'
import { importRecords } from '@/lib/api/ingest'
import { MAX_FILES_PER_BATCH } from '@/lib/ingest'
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

function FileTypeIcon({ fileName }: { fileName: string }) {
  const extension = extensionOf(fileName)
  const Icon = extension === '.json' ? Braces : extension === '.csv' ? Table2 : FileText

  return <Icon aria-hidden className="h-4 w-4 shrink-0 text-muted" />
}

function isImportable(item: UploadQueueItem): boolean {
  return item.parse.errors.length === 0 && item.parse.records.length > 0
}

interface UploadPanelProps {
  projectId: string
  /** Ref IDs already in the project, for the duplicate notice. */
  existingRefIds: Set<string>
  onImported: () => void
}

export function UploadPanel({ projectId, existingRefIds, onImported }: UploadPanelProps) {
  const { toast } = useToast()
  const reducedMotion = usePrefersReducedMotion()
  const { items, adding, addFiles, removeItem, clear, updateItem } = useUploadQueue()

  const inputRef = useRef<HTMLInputElement>(null)
  const skipRef = useRef(false)

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [dragActive, setDragActive] = useState(false)
  const [running, setRunning] = useState(false)
  const [runPath, setRunPath] = useState<'plain' | 'dunk' | null>(null)
  const [dunkOpen, setDunkOpen] = useState(false)
  const [dunkPhase, setDunkPhase] = useState<DunkPhase>('idle')
  const [dunkFileId, setDunkFileId] = useState<string | null>(null)
  const [pop, setPop] = useState<string | null>(null)

  const selected = items.find((item) => item.id === selectedId) ?? items[0] ?? null
  const importable = items.filter(isImportable)
  const dunkItem = items.find((item) => item.id === dunkFileId) ?? null
  const existingCount = selected
    ? selected.parse.records.filter((record) => existingRefIds.has(record.ref_id)).length
    : 0

  const handleFiles = async (files: File[]) => {
    if (files.length === 0) {
      return
    }

    const { added, overflow } = await addFiles(files)

    if (added.length > 0) {
      setSelectedId((current) => current ?? added[0].id)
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
  }

  const runImport = async (mode: 'plain' | 'dunk') => {
    if (running || importable.length === 0) {
      return
    }

    skipRef.current = false
    setRunning(true)
    setRunPath(mode)

    if (mode === 'dunk') {
      setDunkOpen(true)
    }

    let filesImported = 0
    let created = 0
    let updated = 0
    // Files that could not be parsed are reported as failed in the summary.
    let failed = items.filter((item) => item.parse.errors.length > 0).length

    for (const item of importable) {
      setSelectedId(item.id)
      setDunkFileId(item.id)
      setDunkPhase('idle')
      setPop(null)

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
        updateItem(item.id, { status: 'imported', result, error: null })
        onImported()

        if (mode === 'dunk' && !skipRef.current) {
          await delay(400)
        }
      } catch (error) {
        failed += 1
        updateItem(item.id, { status: 'error', error: getApiErrorMessage(error) })

        if (mode === 'dunk') {
          setPop(null)
          setDunkPhase('bounce')
          await delay(650)
        }
      }
    }

    setPop(null)
    setDunkPhase('idle')
    setDunkFileId(null)
    setRunPath(null)
    setRunning(false)

    const summary = [
      `${filesImported} ${filesImported === 1 ? 'file' : 'files'} imported`,
      `${created} records created`,
      `${updated} updated`,
    ]

    if (failed > 0) {
      summary.push(`${failed} failed`)
    }

    toast({
      title: failed > 0 && filesImported === 0 ? 'Import failed' : 'Import finished',
      description: summary.join(', '),
      variant: failed > 0 && filesImported === 0 ? 'error' : 'default',
    })
  }

  return (
    <div className="space-y-4">
      <div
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
          'rounded-xl border border-dashed bg-surface p-6 text-center transition-colors',
          dragActive ? 'border-primary bg-surface-2' : 'border-border',
        )}
      >
        <UploadCloud aria-hidden className="mx-auto h-6 w-6 text-primary" />
        <p className="mt-2 text-sm font-medium text-text">Drag and drop files here</p>
        <p className="mt-0.5 text-xs text-muted">
          Markdown, JSON or CSV · up to 2 MB each · {MAX_FILES_PER_BATCH} files per batch
        </p>
        <Button
          variant="secondary"
          size="sm"
          className="mt-3"
          loading={adding}
          onClick={() => inputRef.current?.click()}
        >
          Browse files
        </Button>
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

      {items.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div className="space-y-3">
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

            <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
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
                className="border-accent text-accent hover:bg-surface-2"
                onClick={() => void runImport('dunk')}
                disabled={importable.length === 0 || running}
              >
                Dunk it
              </Button>
              {running && runPath === 'dunk' && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    skipRef.current = true
                  }}
                >
                  <SkipForward aria-hidden className="h-4 w-4" />
                  Skip animation
                </Button>
              )}
            </div>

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
