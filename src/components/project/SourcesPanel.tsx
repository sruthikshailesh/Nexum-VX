import { useState } from 'react'
import { ChevronDown, ChevronRight, FileText, GitBranch, Trash2, UploadCloud } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { Skeleton } from '@/components/ui/Skeleton'
import { useToast } from '@/hooks/useToast'
import { getApiErrorMessage } from '@/lib/api/client'
import { resetDemo } from '@/lib/api/demo'
import { deleteSource } from '@/lib/api/sources'
import { DEMO_SOURCE_NAME } from '@/lib/demo/shopsphere'
import { formatBytes, formatDate } from '@/lib/format'
import type { SourceRow } from '@/types/database'

interface SourcesPanelProps {
  projectId: string
  sources: SourceRow[]
  loading: boolean
  error: string | null
  onRetry: () => void
  onChanged: () => void
}

function SourceIcon({ source }: { source: SourceRow }) {
  if (source.kind === 'github') {
    return <GitBranch aria-hidden className="h-4 w-4 shrink-0 text-muted" />
  }

  if (source.name === DEMO_SOURCE_NAME) {
    return <FileText aria-hidden className="h-4 w-4 shrink-0 text-muted" />
  }

  return <UploadCloud aria-hidden className="h-4 w-4 shrink-0 text-muted" />
}

export function SourcesPanel({
  projectId,
  sources,
  loading,
  error,
  onRetry,
  onChanged,
}: SourcesPanelProps) {
  const { toast } = useToast()
  const [open, setOpen] = useState(true)
  const [pendingDelete, setPendingDelete] = useState<SourceRow | null>(null)
  const [deleting, setDeleting] = useState(false)

  const confirmDelete = async () => {
    if (!pendingDelete) {
      return
    }

    setDeleting(true)
    const isDemoSource = pendingDelete.name === DEMO_SOURCE_NAME

    try {
      if (isDemoSource) {
        const result = await resetDemo(projectId)
        toast({
          title: 'Demo source deleted',
          description: `${result.deleted} demo records removed.`,
        })
      } else {
        const result = await deleteSource(pendingDelete.id, projectId)
        toast({
          title: 'Source deleted',
          description: `${pendingDelete.file_name ?? pendingDelete.name} and ${result.deletedRecords} records removed.`,
        })
      }

      setPendingDelete(null)
      onChanged()
    } catch (deleteError) {
      console.error('[sources] delete failed', deleteError)
      toast({
        title: 'Could not delete the source',
        description: getApiErrorMessage(deleteError),
        variant: 'error',
      })
    } finally {
      setDeleting(false)
    }
  }

  const pendingCount = pendingDelete?.record_count ?? 0

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-text"
        >
          {open ? (
            <ChevronDown aria-hidden className="h-4 w-4 text-muted" />
          ) : (
            <ChevronRight aria-hidden className="h-4 w-4 text-muted" />
          )}
          Sources
          <span className="text-xs font-normal text-muted">({sources.length})</span>
        </button>
      </div>

      {open && (
        <div>
          {loading ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
            </div>
          ) : error ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3">
              <p className="text-sm text-muted">{error}</p>
              <Button size="sm" variant="secondary" onClick={onRetry}>
                Retry
              </Button>
            </div>
          ) : sources.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border bg-surface px-4 py-5 text-sm text-muted">
              No sources yet. Uploaded files appear here.
            </p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {sources.map((source) => (
                <li
                  key={source.id}
                  className="flex items-start gap-3 rounded-xl border border-border bg-surface p-3"
                >
                  <SourceIcon source={source} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-text">
                      {source.file_name ?? source.name}
                    </p>
                    <p className="text-xs text-muted">
                      {source.record_count ?? 0}{' '}
                      {(source.record_count ?? 0) === 1 ? 'record' : 'records'} ·{' '}
                      {source.kind === 'github' ? 'GitHub' : 'Upload'}
                      {source.size_bytes ? ` · ${formatBytes(source.size_bytes)}` : ''}
                    </p>
                    <p className="text-[11px] text-muted">Added {formatDate(source.created_at)}</p>
                    {source.status !== 'ready' && (
                      <Badge
                        className="mt-1"
                        variant={
                          source.status === 'failed'
                            ? 'conflicting'
                            : source.status === 'importing'
                              ? 'primary'
                              : 'neutral'
                        }
                      >
                        {source.status === 'failed' && source.error ? source.error : source.status}
                      </Badge>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPendingDelete(source)}
                    aria-label={`Delete source ${source.file_name ?? source.name}`}
                    className="rounded-lg p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-evidence-conflicting"
                  >
                    <Trash2 aria-hidden className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <Modal
        open={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        title="Delete source"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPendingDelete(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void confirmDelete()} loading={deleting}>
              Delete source
            </Button>
          </>
        }
      >
        <div className="space-y-2 text-sm text-muted">
          <p>
            Deleting{' '}
            <span className="font-medium text-text">
              {pendingDelete?.file_name ?? pendingDelete?.name}
            </span>{' '}
            also deletes its {pendingCount} {pendingCount === 1 ? 'record' : 'records'}. This cannot
            be undone.
          </p>
          {pendingDelete?.name === DEMO_SOURCE_NAME && (
            <Badge variant="primary">Demo source: its records are removed with resetDemo</Badge>
          )}
        </div>
      </Modal>
    </section>
  )
}
