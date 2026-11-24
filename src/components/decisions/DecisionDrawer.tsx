import { useEffect, useState } from 'react'
import { Pin } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { useWorkspace } from '@/hooks/useWorkspace'
import { addPin } from '@/lib/sidebar/pins'
import { Drawer } from '@/components/ui/Drawer'
import { Textarea } from '@/components/ui/Textarea'
import { RecordChip } from '@/components/nexum/RecordChip'
import { EvidenceTrail } from '@/components/nexum/EvidenceTrail'
import { evidenceLabel } from '@/lib/api/decisions'
import type { DecisionDetail, DecisionItem } from '@/lib/api/decisions'
import { kindChip, statusChip, implementationChip, toneClasses } from './helpers'

interface DecisionDrawerProps {
  open: boolean
  decision: DecisionDetail | null
  loading: boolean
  onClose: () => void
  onOpenRef: (refId: string) => void
  onOpenFinding: (id: string) => void
  onAccept: (id: string) => Promise<void>
  onReject: (id: string, note: string) => Promise<void>
  onRestore: (id: string) => Promise<void>
  onSaveRationale: (id: string, fields: { title?: string; summary?: string; rationale?: string; decidedAt?: string; owner?: string }) => Promise<void>
  onSupersede: (id: string, targetId: string, note?: string) => Promise<void>
  acceptedDecisions: DecisionItem[]
}

export function DecisionDrawer({
  open,
  decision,
  loading,
  onClose,
  onOpenRef,
  onOpenFinding,
  onAccept,
  onReject,
  onRestore,
  onSaveRationale,
  onSupersede,
  acceptedDecisions,
}: DecisionDrawerProps) {
  const { user } = useAuth()
  const { workspace } = useWorkspace()
  const { toast } = useToast()
  const [rationale, setRationale] = useState('')
  const [title, setTitle] = useState('')
  const [summary, setSummary] = useState('')
  const [decidedAt, setDecidedAt] = useState('')
  const [owner, setOwner] = useState('')
  const [rejectNote, setRejectNote] = useState('')
  const [rejecting, setRejecting] = useState(false)
  const [superseding, setSuperseding] = useState(false)
  const [supersedeTarget, setSupersedeTarget] = useState('')
  const [supersedeNote, setSupersedeNote] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (decision) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRationale(decision.rationale ?? '')
      setTitle(decision.title)
      setSummary(decision.summary ?? '')
      setDecidedAt(decision.decidedAt ?? '')
      setOwner(decision.owner ?? '')
    }
  }, [decision])

  const handleSave = async () => {
    if (!decision) return
    setSaving(true)
    try {
      await onSaveRationale(decision.id, {
        title: title.trim() || undefined,
        summary: summary,
        rationale: rationale,
        decidedAt: decidedAt || undefined,
        owner: owner.trim() || undefined,
      })
      toast({ title: 'Saved', variant: 'success' })
    } catch (error) {
      console.error('[decisions] save failed', error)
      toast({ title: (error as Error).message, variant: 'error' })
    } finally {
      setSaving(false)
    }
  }

  const handleReject = async () => {
    if (!decision) return
    if (!rejectNote.trim()) {
      toast({ title: 'A rejection needs a note.', variant: 'error' })
      return
    }
    try {
      await onReject(decision.id, rejectNote.trim())
      setRejecting(false)
      setRejectNote('')
      onClose()
    } catch (error) {
      console.error('[decisions] reject failed', error)
      toast({ title: (error as Error).message, variant: 'error' })
    }
  }

  const handleSupersede = async () => {
    if (!decision || !supersedeTarget) return
    try {
      await onSupersede(decision.id, supersedeTarget, supersedeNote.trim() || undefined)
      setSuperseding(false)
      setSupersedeTarget('')
      setSupersedeNote('')
      onClose()
    } catch (error) {
      console.error('[decisions] supersede failed', error)
      toast({ title: (error as Error).message, variant: 'error' })
    }
  }

  const kind = decision ? kindChip(decision.kind) : null
  const status = decision ? statusChip(decision.status) : null
  const impl = decision ? implementationChip(decision.implementationStatus) : null

  const evidenceNodes = decision
    ? decision.sources.map((s) => ({
        label: s.type === 'meeting' || s.type === 'document' ? 'DISCUSSION' : 'ISSUE TRACKING',
        refId: s.refId,
        excerpt: s.excerpt ?? undefined,
      }))
        .concat(
          decision.implementation.map((s) => ({
            label:
              s.type === 'commit' || (s.type === 'pr' && s.status === 'merged')
                ? 'MERGED CODE'
                : 'CODE EVIDENCE',
            refId: s.refId,
            excerpt: s.excerpt ?? undefined,
          })),
        )
    : []

  // map labels properly using evidenceLabel
  const evidenceNodes2 = decision
    ? [...decision.sources, ...decision.implementation].map((s) => ({
        label: evidenceLabel(s),
        refId: s.refId,
        excerpt: s.excerpt ?? undefined,
      }))
    : []

  const nodes = evidenceNodes2.length > 0 ? evidenceNodes2 : evidenceNodes

  return (
    <Drawer open={open} onClose={onClose} title={decision?.title ?? 'Decision'} widthClassName="max-w-2xl">
      {loading && <p className="text-muted">Loading…</p>}
      {!loading && decision && (
        <div className="space-y-6">
          <div className="flex justify-end">
            <button
              type="button"
              aria-label="Pin decision to sidebar"
              onClick={() => {
                addPin(window.localStorage, { userId: user?.id ?? null, workspaceId: workspace?.id ?? null }, {
                  kind: 'decision',
                  id: decision.id,
                  projectId: decision.projectId ?? null,
                  label: decision.title,
                })
                toast({ title: 'Pinned to sidebar', duration: 2000 })
              }}
              className="rounded-sm p-1 text-text-faint transition-colors hover:text-primary"
            >
              <Pin aria-hidden className="h-4 w-4" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {kind && <span className={`rounded-full border px-2 py-0.5 text-xs ${toneClasses(kind.tone)}`}>{kind.label}</span>}
            {status && <span className={`rounded-full border px-2 py-0.5 text-xs ${toneClasses(status.tone)}`}>{status.label}</span>}
            {impl && <span className={`rounded-full border px-2 py-0.5 text-xs ${toneClasses(impl.tone)}`}>{impl.label}</span>}
          </div>

          {decision.decidedAt && (
            <p className="text-xs text-muted">
              {decision.decidedAt}
              {decision.owner && ` · Recorded by ${decision.owner}`}
            </p>
          )}

          <section className="space-y-2">
            <h4 className="eyebrow">Sources</h4>
            <div className="space-y-2">
              {decision.sources.map((s) => (
                <div key={s.recordId} className="rounded-lg border border-border bg-surface p-3">
                  <div className="flex items-center gap-2">
                    <RecordChip refId={s.refId} onOpen={onOpenRef} />
                    <span className="text-xs text-muted">{s.title}</span>
                  </div>
                  {s.excerpt && <p className="mt-2 text-sm italic text-text-muted">"{s.excerpt}"</p>}
                </div>
              ))}
            </div>
          </section>

          {nodes.length > 0 && (
            <section className="space-y-2">
              <h4 className="eyebrow">Evidence trail</h4>
              <EvidenceTrail nodes={nodes} onOpen={onOpenRef} />
            </section>
          )}

          {decision.implementation.length > 0 && (
            <section className="space-y-2">
              <h4 className="eyebrow">Implementation</h4>
              <div className="flex flex-wrap gap-1.5">
                {decision.implementation.map((s) => (
                  <RecordChip key={s.recordId} refId={s.refId} onOpen={onOpenRef} />
                ))}
              </div>
            </section>
          )}

          {decision.relatedFindings.length > 0 && (
            <section className="space-y-2">
              <h4 className="eyebrow">Related findings</h4>
              <div className="flex flex-wrap gap-1.5">
                {decision.relatedFindings.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onOpenFinding(f.id)}
                    className="rounded-full border border-border bg-surface-2 px-2 py-0.5 text-fine text-primary hover:border-primary"
                  >
                    {f.title}
                  </button>
                ))}
              </div>
            </section>
          )}

          <section className="space-y-2">
            <h4 className="eyebrow">Rationale</h4>
            <p className="text-xs text-muted">Written by a person. NEXUM never infers a rationale.</p>
            <Textarea
              value={rationale}
              onChange={(e) => setRationale(e.target.value)}
              maxLength={1000}
              rows={4}
            />
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted">{rationale.length}/1000</span>
              <Button size="sm" onClick={() => void handleSave()} loading={saving}>
                Save
              </Button>
            </div>
          </section>

          <section className="space-y-2">
            <h4 className="eyebrow">Edit fields</h4>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs">
                <span className="text-muted">Title</span>
                <input
                  className="mt-1 w-full rounded-lg border border-border-field bg-bg px-2 py-1.5 text-sm"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={200}
                />
              </label>
              <label className="text-xs">
                <span className="text-muted">Recorded by</span>
                <input
                  className="mt-1 w-full rounded-lg border border-border-field bg-bg px-2 py-1.5 text-sm"
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                />
              </label>
              <label className="text-xs">
                <span className="text-muted">Decided date</span>
                <input
                  type="date"
                  className="mt-1 w-full rounded-lg border border-border-field bg-bg px-2 py-1.5 text-sm"
                  value={decidedAt}
                  onChange={(e) => setDecidedAt(e.target.value)}
                />
              </label>
            </div>
            <label className="text-xs">
              <span className="text-muted">Summary</span>
              <Textarea value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={1000} rows={2} />
            </label>
            <Button size="sm" variant="secondary" onClick={() => void handleSave()} loading={saving}>
              Save changes
            </Button>
          </section>

          {decision.caveat && (
            <p className="rounded-md border border-accent/40 bg-accent-soft px-3 py-2 text-xs text-accent">
              {decision.caveat}
            </p>
          )}

          <section className="space-y-2">
            <h4 className="eyebrow">History</h4>
            <ol className="space-y-2 border-l border-border pl-3">
              {decision.events.map((ev) => (
                <li key={ev.id} className="text-xs">
                  <span className="font-medium text-text">{ev.event}</span>
                  {ev.note && <span className="text-muted"> — {ev.note}</span>}
                  <span className="ml-2 text-muted">{ev.createdAt}</span>
                </li>
              ))}
            </ol>
          </section>

          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
            {decision.status === 'candidate' && (
              <Button size="sm" onClick={() => void onAccept(decision.id)}>Accept</Button>
            )}
            {decision.status === 'accepted' && (
              <Button size="sm" variant="secondary" onClick={() => setSuperseding(true)}>
                Supersede
              </Button>
            )}
            {(decision.status === 'candidate' || decision.status === 'accepted') && (
              <Button size="sm" variant="ghost" onClick={() => setRejecting(true)}>
                Reject
              </Button>
            )}
            {decision.status === 'rejected' && (
              <Button size="sm" variant="secondary" onClick={() => void onRestore(decision.id)}>
                Restore
              </Button>
            )}
            {decision.status === 'superseded' && (
              <Button size="sm" variant="secondary" onClick={() => void onRestore(decision.id)}>
                Restore
              </Button>
            )}
          </div>

          {rejecting && (
            <div className="space-y-2 rounded-lg border border-border bg-surface-2 p-3">
              <Textarea
                label="Rejection note (required)"
                value={rejectNote}
                onChange={(e) => setRejectNote(e.target.value)}
                rows={2}
              />
              <div className="flex gap-2">
                <Button size="sm" onClick={() => void handleReject()}>Reject</Button>
                <Button size="sm" variant="ghost" onClick={() => setRejecting(false)}>Cancel</Button>
              </div>
            </div>
          )}

          {superseding && (
            <div className="space-y-2 rounded-lg border border-border bg-surface-2 p-3">
              <label className="text-xs">
                <span className="text-muted">Replacement decision (accepted)</span>
                <select
                  className="mt-1 w-full rounded-lg border border-border-field bg-bg px-2 py-1.5 text-sm"
                  value={supersedeTarget}
                  onChange={(e) => setSupersedeTarget(e.target.value)}
                >
                  <option value="">Choose…</option>
                  {acceptedDecisions
                    .filter((d) => d.id !== decision.id)
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title}
                      </option>
                    ))}
                </select>
              </label>
              <Textarea
                label="Note (optional)"
                value={supersedeNote}
                onChange={(e) => setSupersedeNote(e.target.value)}
                rows={2}
              />
              <div className="flex gap-2">
                <Button size="sm" onClick={() => void handleSupersede()} disabled={!supersedeTarget}>
                  Supersede
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setSuperseding(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Drawer>
  )
}
