import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Braces, FileText, Table2, UploadCloud, X } from 'lucide-react'
import { DunkStage } from '@/components/nexum/DunkStage'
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
import { runDunkBatch } from '@/lib/dunk/orchestrator'
import { paceFor } from '@/lib/dunk/pacing'
import { primeDunkSound } from '@/lib/dunk/sound'
import type { DunkCard } from '@/components/nexum/DunkScene'
import type { ShotPlan } from '@/lib/dunk/types'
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
  const [dunkFileId, setDunkFileId] = useState<string | null>(null)
  const [dunkShot, setDunkShot] = useState<ShotPlan | null>(null)
  const [dunkWaiting, setDunkWaiting] = useState(false)
  const [dunkStack, setDunkStack] = useState<DunkCard[]>([])
  const [dunkCrumpleMs, setDunkCrumpleMs] = useState(700)
  const [dunkProgress, setDunkProgress] = useState({ imported: 0, total: 0, records: 0 })
  const [announce, setAnnounce] = useState('')
  const shotResolveRef = useRef<((error?: unknown) => void) | null>(null)
  const waitTimerRef = useRef<number | null>(null)
  const sceneFailureRef = useRef<unknown>(null)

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

  // Never leave the orchestration awaiting a shot that can no longer finish.
  useEffect(() => {
    return () => {
      if (waitTimerRef.current !== null) {
        window.clearTimeout(waitTimerRef.current)
      }
      shotResolveRef.current?.()
    }
  }, [])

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
    setDunkShot(null)
    setDunkWaiting(false)
    setDunkStack([])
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

  const clearWaitTimer = () => {
    if (waitTimerRef.current !== null) {
      window.clearTimeout(waitTimerRef.current)
      waitTimerRef.current = null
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
    const initialFailed = items.filter((item) => item.parse.records.length === 0).length
    let failed = initialFailed
    const total = importable.length
    const endActivity = beginActivity()

    // Both paths call this exact function, so Dunk it and Import save the same
    // records in the same order.
    const importOne = async (item: UploadQueueItem) => {
      const result = await importRecords({
        projectId,
        fileName: item.fileName,
        mime: item.mime,
        sizeBytes: item.size,
        records: item.parse.records,
      })

      links += countLinks(item.parse.records)
      onImported()
      return result
    }

    if (mode === 'dunk') {
      const jobs = importable.map((item) => ({
        id: item.id,
        fileName: item.fileName,
        recordCount: item.parse.records.length,
      }))
      const pace = paceFor(jobs.length)
      setDunkProgress({ imported: 0, total: jobs.length, records: 0 })
      const itemsById = new Map(importable.map((item) => [item.id, item]))

      const result = await runDunkBatch(
        jobs,
        {
          importOne: (job) => {
            const item = itemsById.get(job.id)

            if (!item) {
              throw new Error(`${job.fileName} is no longer in the queue`)
            }

            return importOne(item)
          },
          update: (job, patch) => updateItem(job.id, patch),
          announce: setAnnounce,
          onCrumple: (job, crumpleMs) => {
            clearWaitTimer()
            sceneFailureRef.current = null
            setSelectedId(job.id)
            setDunkFileId(job.id)
            setDunkShot(null)
            setDunkWaiting(false)
            setDunkCrumpleMs(crumpleMs)
            const index = jobs.findIndex((entry) => entry.id === job.id)
            setDunkStack(
              jobs
                .slice(index + 1, index + 11)
                .map((entry) => ({ fileName: entry.fileName, recordCount: entry.recordCount })),
            )
            // Show "importing" only if the import outlives the aim beat.
            waitTimerRef.current = window.setTimeout(() => {
              setDunkWaiting(true)
              waitTimerRef.current = null
            }, 120 + pace.crumpleMs + (pace.quick ? 120 : 350))
          },
          playShot: (plan) =>
            new Promise<void>((resolve, reject) => {
              if (sceneFailureRef.current) {
                reject(sceneFailureRef.current)
                return
              }

              clearWaitTimer()
              setDunkWaiting(false)
              shotResolveRef.current = (error?: unknown) => {
                shotResolveRef.current = null

                if (error) {
                  reject(error)
                } else {
                  resolve()
                }
              }
              setDunkShot(plan)
            }),
          progress: setDunkProgress,
          wait: delay,
          isSkipped: () => skipRef.current,
          isCancelled: () => stopRef.current,
          reducedMotion,
        },
        initialFailed,
      )

      filesImported = result.imported
      created = result.created
      updated = result.updated
      failed = result.failed

      if (result.animationStopped) {
        toast({
          title: 'Animation stopped, finishing import',
          description: 'The rest of the batch used the plain import path.',
        })
      }

      // Skip, cancel and animation failures finish the remaining files plainly.
      const remaining = new Set(result.remaining.map((job) => job.id))

      for (const item of importable) {
        if (!remaining.has(item.id)) {
          continue
        }

        setSelectedId(item.id)
        setAnnounce(`Importing ${item.fileName}.`)
        updateItem(item.id, { status: 'importing', error: null })

        try {
          const imported = await importOne(item)
          filesImported += 1
          created += imported.created
          updated += imported.updated
          updateItem(item.id, { status: 'imported', result: imported, error: null })
          setAnnounce(
            `${item.fileName} imported: ${imported.created} created, ${imported.updated} updated.`,
          )
        } catch (error) {
          failed += 1
          updateItem(item.id, { status: 'error', error: getApiErrorMessage(error) })
          setAnnounce(`${item.fileName} could not be imported.`)
        }
      }
    } else {
      for (let index = 0; index < total; index += 1) {
        if (stopRef.current) {
          break
        }

        const item = importable[index]
        setSelectedId(item.id)
        setAnnounce(`Importing ${item.fileName}, file ${index + 1} of ${total}.`)
        updateItem(item.id, { status: 'importing', error: null })

        try {
          const imported = await importOne(item)
          filesImported += 1
          created += imported.created
          updated += imported.updated
          updateItem(item.id, { status: 'imported', result: imported, error: null })
          setAnnounce(
            `${item.fileName} imported: ${imported.created} created, ${imported.updated} updated.`,
          )
        } catch (error) {
          failed += 1
          updateItem(item.id, { status: 'error', error: getApiErrorMessage(error) })
          setAnnounce(`${item.fileName} could not be imported.`)
        }
      }
    }

    endActivity()
    const cancelled = stopRef.current

    clearWaitTimer()
    setDunkShot(null)
    setDunkWaiting(false)
    setDunkFileId(null)
    setDunkStack([])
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
                onClick={() => {
                  primeDunkSound()
                  void runImport('dunk')
                }}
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
                    shotResolveRef.current?.()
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
                    shotResolveRef.current?.()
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
                error={dunkItem?.error ?? null}
                stack={dunkStack}
                shot={dunkShot}
                waiting={dunkWaiting}
                crumpleMs={dunkCrumpleMs}
                quick={dunkCrumpleMs < 500}
                progress={dunkProgress}
                reducedMotion={reducedMotion}
                onShotComplete={() => shotResolveRef.current?.()}
                onShotError={(error) => {
                  sceneFailureRef.current = error
                  shotResolveRef.current?.(error)
                }}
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
