import { useState } from 'react'
import { AlertCircle, FileText, Trash2 } from 'lucide-react'
import { Badge, type BadgeVariant } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { Spinner } from '@/components/ui/Spinner'
import { formatBytes } from '@/lib/format'
import type { SourceRow } from '@/types/database'

const STATUS: Record<string, { label: string; variant: BadgeVariant }> = {
  ready: { label: 'Ready', variant: 'verified' },
  importing: { label: 'Importing', variant: 'partial' },
  failed: { label: 'Failed', variant: 'conflicting' },
}

interface SourceListProps {
  sources: SourceRow[]
  loading: boolean
  error: string | null
  onRetry: () => void
  onDelete: (source: SourceRow) => Promise<void>
}

export function SourceList({ sources, loading, error, onRetry, onDelete }: SourceListProps) {
  const [pendingDelete, setPendingDelete] = useState<SourceRow | null>(null)
  const [deleting, setDeleting] = useState(false)

  const confirmDelete = async () => {
    if (!pendingDelete) {
      return
    }

    setDeleting(true)

    try {
      await onDelete(pendingDelete)
      setPendingDelete(null)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-base font-semibold text-text">Sources</h2>
        <p className="text-sm text-muted">Uploaded files and the records they produced.</p>
      </div>

      {loading ? (
        <div className="flex justify-center rounded-xl border border-border bg-surface py-8">
          <Spinner label="Loading sources" />
        </div>
      ) : error ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-evidence-conflicting bg-surface px-4 py-3">
          <p className="text-sm text-muted">{error}</p>
          <Button size="sm" variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        </div>
      ) : sources.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-surface px-4 py-6 text-sm text-muted">
          No sources yet. Uploaded files appear here.
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
          {sources.map((source) => {
            const name = source.file_name ?? source.name
            const status = STATUS[source.status] ?? {
              label: source.status,
              variant: 'neutral' as BadgeVariant,
            }

            return (
              <li key={source.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <FileText aria-hidden className="h-4 w-4 shrink-0 text-muted" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-text">{name}</p>
                  <p className="text-xs text-muted">
                    {source.record_count ?? 0} {source.record_count === 1 ? 'record' : 'records'} ·{' '}
                    {formatBytes(source.size_bytes)} ·{' '}
                    {source.kind === 'upload' ? 'Upload' : 'GitHub'}
                  </p>
                  {source.error && (
                    <p className="mt-1 flex items-start gap-1 text-xs text-evidence-conflicting">
                      <AlertCircle aria-hidden className="mt-0.5 h-3 w-3 shrink-0" />
                      {source.error}
                    </p>
                  )}
                </div>
                <Badge variant={status.variant}>{status.label}</Badge>
                <button
                  type="button"
                  onClick={() => setPendingDelete(source)}
                  aria-label={`Delete source ${name}`}
                  className="rounded-lg p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-evidence-conflicting"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            )
          })}
        </ul>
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
        <p className="text-sm text-muted">
          Deleting{' '}
          <span className="font-medium text-text">
            {pendingDelete?.file_name ?? pendingDelete?.name}
          </span>{' '}
          also deletes its {pendingDelete?.record_count ?? 0}{' '}
          {(pendingDelete?.record_count ?? 0) === 1 ? 'record' : 'records'}. This cannot be undone.
        </p>
      </Modal>
    </section>
  )
}
