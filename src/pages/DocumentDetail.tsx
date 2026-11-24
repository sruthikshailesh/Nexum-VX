import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft,
  Check,
  Pin,
  Copy,
  Download,
  Eye,
  FileOutput,
  Lock,
  Pencil,
  Printer,
  RefreshCw,
} from 'lucide-react'
import { MarkdownDocument } from '@/components/outputs/MarkdownDocument'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ErrorState } from '@/components/ui/ErrorState'
import { Modal } from '@/components/ui/Modal'
import { Skeleton } from '@/components/ui/Skeleton'
import { Textarea } from '@/components/ui/Textarea'
import { useAuth } from '@/hooks/useAuth'
import { useRecordPreview } from '@/hooks/useRecordPreview'
import { useToast } from '@/hooks/useToast'
import { useWorkspace } from '@/hooks/useWorkspace'
import { addPin } from '@/lib/sidebar/pins'
import { pushRecent } from '@/lib/sidebar/recents'
import { getApiErrorMessage } from '@/lib/api/client'
import {
  approveDocument,
  generateDocument,
  getDocument,
  listDocuments,
  loadGenerationInput,
  saveDraftEdit,
} from '@/lib/api/documents'
import { evidenceStates } from '@/lib/evidence'
import { formatDate } from '@/lib/format'
import { OUTPUT_LABELS, outputFilename } from '@/lib/outputs'
import type { GenerationInput } from '@/lib/outputs'
import { beginActivity } from '@/lib/activity'
import { projectTabPath } from '@/lib/projectTabs'
import { triggerSparkles } from '@/lib/sparkle'
import type { DocumentRow } from '@/types/database'

type ViewMode = 'preview' | 'edit'

interface DocumentPageData {
  row: DocumentRow | null
  documents: DocumentRow[]
  generation: GenerationInput
}

async function fetchDocumentPage(
  projectId: string,
  documentId: string,
): Promise<DocumentPageData> {
  const [row, documents, generation] = await Promise.all([
    getDocument(documentId),
    listDocuments(projectId),
    loadGenerationInput(projectId),
  ])

  return { row, documents, generation }
}

export default function DocumentDetail() {
  const { projectId = '', documentId = '' } = useParams<{
    projectId: string
    documentId: string
  }>()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { workspace } = useWorkspace()
  const { toast } = useToast()
  const { openRecord } = useRecordPreview()

  const [document, setDocument] = useState<DocumentRow | null>(null)
  const [versions, setVersions] = useState<DocumentRow[]>([])
  const [input, setInput] = useState<GenerationInput | null>(null)
  const [content, setContent] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [mode, setMode] = useState<ViewMode>('preview')
  const [saving, setSaving] = useState(false)
  const [approving, setApproving] = useState(false)
  const [approveOpen, setApproveOpen] = useState(false)
  const [approveNote, setApproveNote] = useState('')
  const [regenerateOpen, setRegenerateOpen] = useState(false)
  const [statusMessage, setStatusMessage] = useState('')
  const [guard, setGuard] = useState<(() => void) | null>(null)

  const applyPage = useCallback((data: DocumentPageData) => {
    setError(null)

    if (!data.row) {
      setError('This document no longer exists, or you do not have access to it.')
      setDocument(null)
    } else {
      setDocument(data.row)
      setContent(data.row.content ?? '')
      setMode('preview')
    }

    setVersions(data.documents)
    setInput(data.generation)
  }, [])

  const load = useCallback(async () => {
    try {
      applyPage(await fetchDocumentPage(projectId, documentId))
    } catch (loadError) {
      console.error('[document] load failed', loadError)
      setError(getApiErrorMessage(loadError))
    } finally {
      setLoading(false)
    }
  }, [applyPage, documentId, projectId])

  useEffect(() => {
    let active = true

    void fetchDocumentPage(projectId, documentId)
      .then((data) => {
        if (active) {
          applyPage(data)
        }
      })
      .catch((loadError: unknown) => {
        console.error('[document] load failed', loadError)

        if (active) {
          setError(getApiErrorMessage(loadError))
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [applyPage, documentId, projectId])

  const dirty = Boolean(document && content !== (document.content ?? ''))

  useEffect(() => {
    if (!document) return
    pushRecent(window.localStorage, { userId: user?.id ?? null, workspaceId: workspace?.id ?? null }, {
      kind: 'document',
      id: document.id,
      projectId,
      label: document.title || OUTPUT_LABELS[document.kind],
      to: `/projects/${projectId}/outputs/${document.id}`,
    })
  }, [document, projectId, user?.id, workspace?.id])

  useEffect(() => {
    if (!dirty) {
      return
    }

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }

    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [dirty])

  const guardAction = useCallback(
    (action: () => void) => {
      if (dirty) {
        setGuard(() => action)
        return
      }

      action()
    },
    [dirty],
  )

  const kindVersions = useMemo(
    () =>
      document
        ? versions
            .filter((row) => row.kind === document.kind)
            .sort((a, b) => b.version - a.version || b.created_at.localeCompare(a.created_at))
        : [],
    [document, versions],
  )

  const knownRefs = useMemo(
    () => new Set((input?.records ?? []).map((record) => record.ref_id)),
    [input],
  )

  const includedFindings = useMemo(() => {
    if (!document) {
      return []
    }

    const byId = new Map((input?.reviewedFindings ?? []).map((finding) => [finding.id, finding]))

    return document.included_finding_ids.map((id) => {
      const finding = byId.get(id)
      return {
        id,
        title: finding?.title ?? 'Reviewed finding',
        state: finding?.effective_state ?? null,
      }
    })
  }, [document, input])

  const handleSave = useCallback(async () => {
    if (!document) {
      return
    }

    setSaving(true)
    setStatusMessage('Saving…')

    try {
      const saved = await saveDraftEdit(document.id, content)
      setDocument(saved)
      setContent(saved.content ?? '')
      setStatusMessage('Draft saved.')
      toast({ title: 'Draft saved', description: 'The edits are stored on this version.' })
      setVersions(await listDocuments(projectId))
    } catch (saveError) {
      console.error('[document] save failed', saveError)
      setStatusMessage('Save failed.')
      toast({
        title: 'Could not save the draft',
        description: getApiErrorMessage(saveError),
        variant: 'error',
      })
    } finally {
      setSaving(false)
    }
  }, [content, document, projectId, toast])

  const handleApprove = useCallback(async () => {
    if (!document) {
      return
    }

    setApproving(true)
    setStatusMessage('Approving…')

    try {
      await approveDocument(document.id, approveNote.trim() || null)
      triggerSparkles()
      setApproveOpen(false)
      setApproveNote('')
      setStatusMessage('Document approved and locked.')
      toast({
        title: 'Document approved',
        description: `v${document.version} is now the accepted version.`,
        variant: 'success',
      })
      await load()
    } catch (approveError) {
      console.error('[document] approval failed', approveError)
      setStatusMessage('Approval failed.')
      toast({
        title: 'Could not approve the document',
        description: getApiErrorMessage(approveError),
        variant: 'error',
      })
    } finally {
      setApproving(false)
    }
  }, [approveNote, document, load, toast])

  const handleRegenerate = useCallback(async () => {
    if (!document) {
      return
    }

    setRegenerateOpen(false)
    setStatusMessage('Regenerating…')
    const endActivity = beginActivity()

    try {
      const next = await generateDocument(projectId, document.kind)
      toast({
        title: 'New draft generated',
        description: `v${next.version} was created from the current reviewed findings.`,
      })
      navigate(`/projects/${projectId}/outputs/${next.id}`)
    } catch (generateError) {
      console.error('[document] regenerate failed', generateError)
      setStatusMessage('Regeneration failed.')
      toast({
        title: 'Could not regenerate the document',
        description: getApiErrorMessage(generateError),
        variant: 'error',
      })
    } finally {
      endActivity()
    }
  }, [document, navigate, projectId, toast])

  const handleDownload = useCallback(() => {
    if (!document) {
      return
    }

    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = window.document.createElement('a')
    anchor.href = url
    anchor.download = outputFilename(document.kind, document.title, document.version)
    window.document.body.append(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
  }, [content, document])

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(content)
      setStatusMessage('Markdown copied to the clipboard.')
      toast({ title: 'Markdown copied' })
    } catch (copyError) {
      console.error('[document] copy failed', copyError)
      toast({ title: 'Could not copy the markdown', variant: 'error' })
    }
  }, [content, toast])

  if (loading) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading document">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-9 w-80 max-w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    )
  }

  if (error || !document) {
    return (
      <ErrorState
        title="Document could not be loaded"
        message={error ?? 'This document no longer exists.'}
        onRetry={() => void load()}
      />
    )
  }

  const accepted = document.status === 'accepted'
  const locked = accepted || document.superseded
  const generatedLabel = formatDate(document.generated_at)
  const approvedLabel = document.approved_at ? formatDate(document.approved_at) : null

  return (
    <div className="space-y-5">
      <p aria-live="polite" className="sr-only">
        {statusMessage}
      </p>

      <div className="no-print space-y-1">
        <Link
          to={projectTabPath(projectId, 'outputs')}
          onClick={(event) => {
            if (!dirty) return
            event.preventDefault()
            guardAction(() => navigate(projectTabPath(projectId, 'outputs')))
          }}
          className="inline-flex items-center gap-1 text-xs font-medium text-primary transition-colors hover:text-primary-hover"
        >
          <ArrowLeft aria-hidden className="h-3 w-3" />
          Back to outputs
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <FileOutput aria-hidden className="h-4 w-4 text-muted" />
          <h1 className="min-w-0 text-xl font-semibold text-text">
            {OUTPUT_LABELS[document.kind]}
          </h1>
          <button
            type="button"
            aria-label="Pin document to sidebar"
            onClick={() => {
              addPin(window.localStorage, { userId: user?.id ?? null, workspaceId: workspace?.id ?? null }, {
                kind: 'document',
                id: document.id,
                projectId,
                label: document.title || OUTPUT_LABELS[document.kind],
              })
              toast({ title: 'Pinned to sidebar', duration: 2000 })
            }}
            className="rounded-sm p-1 text-text-faint transition-colors hover:text-primary"
          >
            <Pin aria-hidden className="h-4 w-4" />
          </button>
          {accepted ? (
            <Badge variant="verified">Accepted v{document.version}</Badge>
          ) : document.superseded ? (
            <Badge variant="neutral">Superseded v{document.version}</Badge>
          ) : (
            <Badge variant="primary">Draft v{document.version}</Badge>
          )}
        </div>
        <p className="text-sm text-muted">
          Generated {generatedLabel}
          {approvedLabel ? ` · Approved ${approvedLabel}` : ''}
          {document.edited ? ' · Hand-edited draft' : ''}
        </p>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_270px]">
        <div className="min-w-0 space-y-4">
          <Card className="no-print p-3">
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="document-version" className="sr-only">
                Version
              </label>
              <select
                id="document-version"
                value={document.id}
                onChange={(event) => {
                  const target = event.target.value
                  if (target === document.id) return
                  guardAction(() => navigate(`/projects/${projectId}/outputs/${target}`))
                }}
                className="h-8 rounded-lg border border-border bg-bg px-2 text-xs text-text focus:border-primary focus:outline-none"
              >
                {kindVersions.map((row) => (
                  <option key={row.id} value={row.id}>
                    v{row.version} · {row.status === 'accepted' ? 'Accepted' : 'Draft'} ·{' '}
                    {formatDate(row.created_at)}
                  </option>
                ))}
              </select>

              <div
                className="flex overflow-hidden rounded-lg border border-border"
                role="group"
                aria-label="View mode"
              >
                <button
                  type="button"
                  aria-pressed={mode === 'preview'}
                  onClick={() => setMode('preview')}
                  className={
                    mode === 'preview'
                      ? 'flex h-8 items-center gap-1 bg-primary-fill px-2.5 text-xs font-medium text-primary'
                      : 'flex h-8 items-center gap-1 px-2.5 text-xs text-muted hover:bg-surface-2 hover:text-text'
                  }
                >
                  <Eye aria-hidden className="h-3.5 w-3.5" />
                  Preview
                </button>
                <button
                  type="button"
                  aria-pressed={mode === 'edit'}
                  onClick={() => {
                    if (locked) return
                    setMode('edit')
                  }}
                  disabled={locked}
                  className={
                    mode === 'edit'
                      ? 'flex h-8 items-center gap-1 bg-primary-fill px-2.5 text-xs font-medium text-primary'
                      : 'flex h-8 items-center gap-1 px-2.5 text-xs text-muted hover:bg-surface-2 hover:text-text disabled:cursor-not-allowed disabled:opacity-50'
                  }
                >
                  <Pencil aria-hidden className="h-3.5 w-3.5" />
                  Edit
                </button>
              </div>

              <div className="ml-auto flex flex-wrap items-center gap-2">
                <Button size="sm" variant="secondary" onClick={handleDownload}>
                  <Download aria-hidden className="h-3.5 w-3.5" />
                  Download .md
                </Button>
                <Button size="sm" variant="secondary" onClick={() => void handleCopy()}>
                  <Copy aria-hidden className="h-3.5 w-3.5" />
                  Copy
                </Button>
                <Button size="sm" variant="secondary" onClick={() => window.print()}>
                  <Printer aria-hidden className="h-3.5 w-3.5" />
                  Print
                </Button>
                {!accepted && (
                  <>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => guardAction(() => setRegenerateOpen(true))}
                    >
                      <RefreshCw aria-hidden className="h-3.5 w-3.5" />
                      Regenerate
                    </Button>
                    <Button size="sm" onClick={() => guardAction(() => setApproveOpen(true))}>
                      <Check aria-hidden className="h-3.5 w-3.5" />
                      Approve
                    </Button>
                  </>
                )}
              </div>
            </div>

            {mode === 'edit' && !locked && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                <div className="flex items-center gap-2 text-xs">
                  {dirty ? (
                    <span className="font-medium text-gold">Unsaved changes</span>
                  ) : (
                    <span className="text-muted">No unsaved changes</span>
                  )}
                  {statusMessage && <span className="text-muted">{statusMessage}</span>}
                </div>
                <Button size="sm" onClick={() => void handleSave()} loading={saving} disabled={!dirty}>
                  Save
                </Button>
              </div>
            )}

            {mode === 'preview' && statusMessage && (
              <p className="mt-2 text-xs text-muted">{statusMessage}</p>
            )}
          </Card>

          {accepted ? (
            <div className="no-print flex items-center gap-2 rounded-lg border border-evidence-verified/40 bg-surface px-3 py-2 text-xs text-evidence-verified">
              <Lock aria-hidden className="h-3.5 w-3.5" />
              Approved on {approvedLabel}. This version is locked; regenerate to make changes.
            </div>
          ) : document.superseded ? (
            <div className="no-print rounded-lg border border-border bg-surface px-3 py-2 text-xs text-muted">
              This version was superseded by a newer accepted version.
            </div>
          ) : (
            <div className="no-print rounded-lg border border-gold-border bg-gold-soft px-3 py-2 text-xs text-text">
              Draft: not approved. Review before sharing.
            </div>
          )}

          <Card className="overflow-hidden p-4 sm:p-6">
            {mode === 'edit' && !locked ? (
              <label className="block space-y-2">
                <span className="text-xs font-medium uppercase tracking-wider text-muted">
                  Markdown
                </span>
                <textarea
                  value={content}
                  onChange={(event) => setContent(event.target.value)}
                  spellCheck={false}
                  aria-label="Document markdown"
                  className="min-h-[60vh] w-full resize-y rounded-lg border border-border bg-bg p-4 font-mono text-xs leading-relaxed text-text focus:border-primary focus:outline-none"
                />
              </label>
            ) : (
              <MarkdownDocument
                markdown={content}
                knownRefs={knownRefs}
                onOpenRef={(refId) => openRecord(refId, projectId)}
              />
            )}
          </Card>
        </div>

        <aside className="no-print space-y-3">
          <details open className="rounded-xl border border-border bg-surface">
            <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-text">
              Included findings ({includedFindings.length})
            </summary>
            <div className="space-y-3 border-t border-border p-4">
              {includedFindings.length === 0 ? (
                <p className="text-xs text-muted">
                  No reviewed findings were included. Review findings and regenerate.
                </p>
              ) : (
                <ul className="space-y-2">
                  {includedFindings.map((finding) => (
                    <li key={finding.id}>
                      <Link
                        to={`/findings/${finding.id}`}
                        className="block text-xs text-text transition-colors hover:text-primary"
                      >
                        {finding.title}
                      </Link>
                      {finding.state && (
                        <span className="text-fine text-muted">
                          {evidenceStates[finding.state].label}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              <div className="border-t border-border pt-3">
                <p className="text-micro font-semibold uppercase tracking-wider text-muted">
                  Not included
                </p>
                <p className="mt-1 text-xs text-muted">
                  {input?.pendingCount ?? 0} pending review
                  {input?.pendingCount ? ` (${input.pendingTitles.slice(0, 3).join(', ')})` : ''}
                  <br />
                  {input?.rejectedCount ?? 0} rejected
                </p>
              </div>
            </div>
          </details>

          {document.approval_note && (
            <div className="rounded-xl border border-border bg-surface p-4">
              <p className="text-micro font-semibold uppercase tracking-wider text-muted">
                Approval note
              </p>
              <p className="mt-1 text-xs text-text">{document.approval_note}</p>
            </div>
          )}
        </aside>
      </div>

      <Modal
        open={approveOpen}
        onClose={() => setApproveOpen(false)}
        title={`Approve ${OUTPUT_LABELS[document.kind]} v${document.version}?`}
        description="Approving locks this version. Regenerate to make changes."
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setApproveOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={() => void handleApprove()} loading={approving}>
              Approve version
            </Button>
          </>
        }
      >
        <Textarea
          label="Approval note (optional)"
          value={approveNote}
          onChange={(event) => setApproveNote(event.target.value)}
          rows={3}
          hint="Stored with this version for the handover trail."
        />
      </Modal>

      <Modal
        open={regenerateOpen}
        onClose={() => setRegenerateOpen(false)}
        title="Regenerate a new version?"
        description="The new version is built from the current reviewed findings."
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setRegenerateOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={() => void handleRegenerate()}>
              Regenerate
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          v{document.version} stays in the version history.
          {document.edited
            ? ' This draft has hand edits; they stay in this older version and are not carried into the new one.'
            : ''}
        </p>
      </Modal>

      <Modal
        open={guard !== null}
        onClose={() => setGuard(null)}
        title="Discard unsaved changes?"
        description="This draft has edits that have not been saved."
        size="sm"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setGuard(null)}>
              Keep editing
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                const action = guard
                setGuard(null)
                action?.()
              }}
            >
              Discard and continue
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">Save the draft first if you want to keep the edits.</p>
      </Modal>
    </div>
  )
}
