import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Pin, X } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { useWorkspace } from '@/hooks/useWorkspace'
import { LinkedText } from '@/components/nexum/LinkedText'
import { RecordChip } from '@/components/nexum/RecordChip'
import { Spinner } from '@/components/ui/Spinner'
import { formatDate } from '@/lib/format'
import { addPin } from '@/lib/sidebar/pins'
import { pushRecent } from '@/lib/sidebar/recents'
import { isTopOverlay, popOverlay, pushOverlay } from '@/lib/overlayStack'
import { recordTypes } from '@/lib/record-types'
import type { RecordDetail } from '@/types/records'

interface RecordDrawerProps {
  open: boolean
  record: RecordDetail | null
  loading?: boolean
  error?: string | null
  projectId?: string | null
  onClose: () => void
  onOpenRef?: (refId: string) => void
}

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function RecordDrawer({
  open,
  record,
  loading = false,
  error = null,
  projectId = null,
  onClose,
  onOpenRef,
}: RecordDrawerProps) {
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const { user } = useAuth()
  const { workspace } = useWorkspace()
  const { toast } = useToast()

  useEffect(() => {
    if (!open || !record) return
    pushRecent(window.localStorage, { userId: user?.id ?? null, workspaceId: workspace?.id ?? null }, {
      kind: 'record',
      id: record.refId,
      projectId,
      label: record.title,
      to: projectId ? `/projects/${projectId}/records` : undefined,
    })
  }, [open, record, projectId, user?.id, workspace?.id])

  useEffect(() => {
    if (!open) {
      return
    }

    const panel = panelRef.current
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    const overlayId = pushOverlay()

    const focusable = () =>
      panel ? Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)) : []

    focusable()[0]?.focus()

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (!isTopOverlay(overlayId)) {
          return
        }
        event.preventDefault()
        onClose()
        return
      }

      if (event.key !== 'Tab') {
        return
      }

      const items = focusable()

      if (items.length === 0) {
        return
      }

      const first = items[0]
      const last = items[items.length - 1]

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    const previousOverflow = document.body.style.overflow

    document.addEventListener('keydown', handleKeyDown)
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      popOverlay(overlayId)
      document.body.style.overflow = previousOverflow
      previouslyFocused?.focus()
    }
  }, [open, onClose])

  if (!open) {
    return null
  }

  const typeLabel = record ? recordTypes[record.type].label : null
  const metadata =
    record?.metadata && typeof record.metadata === 'object' && !Array.isArray(record.metadata)
      ? record.metadata
      : null
  const metadataEntries = metadata
    ? Object.entries(metadata).filter(([key]) => key !== 'related' && key !== 'blocked_by')
    : []

  return createPortal(
    <div className="fixed inset-0 z-drawer">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close record drawer"
        onClick={onClose}
        className="absolute inset-0 bg-scrim"
      />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="absolute inset-y-0 right-0 flex w-full max-w-md animate-drawer-in-right flex-col border-l border-border bg-surface"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border p-5">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wider text-muted">Record</p>
            <h2 id={titleId} className="mt-1 truncate text-base font-semibold text-text">
              {record?.title ?? 'Loading record'}
            </h2>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Pin record to sidebar"
              onClick={() => {
                if (!record) return
                addPin(window.localStorage, { userId: user?.id ?? null, workspaceId: workspace?.id ?? null }, {
                  kind: 'record',
                  id: record.refId,
                  projectId,
                  label: record.title,
                })
                toast({ title: 'Pinned to sidebar', duration: 2000 })
              }}
              className="rounded-lg p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-text"
            >
              <Pin className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close record"
              className="rounded-lg p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-text"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="flex justify-center py-12">
              <Spinner label="Loading record" />
            </div>
          ) : error ? (
            <div className="space-y-1">
              <p className="text-sm font-medium text-text">Record could not be loaded</p>
              <p className="text-sm text-muted">{error}</p>
            </div>
          ) : !record ? (
            <div className="space-y-1">
              <p className="text-sm font-medium text-text">Record not found</p>
              <p className="text-sm text-muted">
                This reference does not exist in the selected project.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <RecordChip refId={record.refId} />
                {typeLabel && <span className="text-xs text-muted">{typeLabel}</span>}
              </div>

              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="text-muted">Status</dt>
                  <dd className="mt-0.5 text-text">{record.status ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-muted">Owner</dt>
                  <dd className="mt-0.5 text-text">{record.owner ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-muted">Date</dt>
                  <dd className="mt-0.5 text-text">
                    {record.occurredAt ? formatDate(record.occurredAt) : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Source</dt>
                  <dd className="mt-0.5 font-mono text-text">{record.sourceName ?? '—'}</dd>
                </div>
              </dl>

              {record.body && <LinkedText text={record.body} onOpen={onOpenRef} />}

              {metadataEntries.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-medium uppercase tracking-wider text-muted">
                    Metadata
                  </p>
                  <pre className="overflow-x-auto rounded-lg border border-border bg-bg p-3 font-mono text-fine leading-relaxed text-muted">
                    {JSON.stringify(Object.fromEntries(metadataEntries), null, 2)}
                  </pre>
                </div>
              )}

              {record.related.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-medium uppercase tracking-wider text-muted">
                    Related records
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {record.related.map((refId) => (
                      <RecordChip key={refId} refId={refId} onOpen={onOpenRef} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
