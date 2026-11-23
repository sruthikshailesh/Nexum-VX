import { useEffect, useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { Textarea } from '@/components/ui/Textarea'
import { RecordChip } from '@/components/nexum/RecordChip'
import { useToast } from '@/hooks/useToast'
import * as decisionsApi from '@/lib/api/decisions'
import type { OutputRecord } from '@/lib/outputs'

interface ManualDecisionModalProps {
  open: boolean
  projectId: string
  records: OutputRecord[]
  onClose: () => void
  onCreated: (decisionId: string) => void
}

export function ManualDecisionModal({ open, projectId, records, onClose, onCreated }: ManualDecisionModalProps) {
  const { toast } = useToast()
  const [kind, setKind] = useState<'decided' | 'open'>('decided')
  const [title, setTitle] = useState('')
  const [summary, setSummary] = useState('')
  const [rationale, setRationale] = useState('')
  const [decidedAt, setDecidedAt] = useState('')
  const [owner, setOwner] = useState('')
  const [refs, setRefs] = useState<string[]>([])
  const [refQuery, setRefQuery] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setKind('decided')
      setTitle('')
      setSummary('')
      setRationale('')
      setDecidedAt('')
      setOwner('')
      setRefs([])
      setRefQuery('')
      setError(null)
    }
  }, [open])

  const filteredRecords = useMemo(() => {
    const q = refQuery.trim().toLowerCase()
    if (!q) return records
    return records.filter((r) => r.ref_id.toLowerCase().includes(q) || r.title.toLowerCase().includes(q))
  }, [records, refQuery])

  const toggleRef = (refId: string) => {
    setRefs((current) =>
      current.includes(refId) ? current.filter((r) => r !== refId) : [...current, refId],
    )
  }

  const handleSubmit = async () => {
    setError(null)
    const problem = decisionsApi.validateManualDecision({
      kind,
      title,
      summary: summary.trim() || null,
      rationale: rationale.trim() || null,
      decidedAt: decidedAt || null,
      owner: owner.trim() || null,
      refs,
    })
    if (problem) {
      setError(problem)
      return
    }

    setSaving(true)
    try {
      const result = await decisionsApi.createManualDecision(projectId, {
        kind,
        title,
        summary: summary.trim() || null,
        rationale: rationale.trim() || null,
        decidedAt: decidedAt || null,
        owner: owner.trim() || null,
        refs,
      })
      toast({ title: 'Decision logged', variant: 'success' })
      onCreated(result.decisionId)
      onClose()
    } catch (err) {
      const mapped = decisionsApi.mapDecisionError(err)
      console.error('[decisions] manual create failed', err)
      setError(mapped.message)
      toast({ title: mapped.message, variant: 'error' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Log a decision"
      size="lg"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button size="sm" onClick={() => void handleSubmit()} loading={saving}>
            Log decision
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setKind('decided')}
            className={`rounded-full border px-3 py-1 text-xs ${kind === 'decided' ? 'border-primary bg-primary-fill text-primary' : 'border-border text-muted'}`}
          >
            Decided
          </button>
          <button
            type="button"
            onClick={() => setKind('open')}
            className={`rounded-full border px-3 py-1 text-xs ${kind === 'open' ? 'border-accent bg-accent-soft text-accent' : 'border-border text-muted'}`}
          >
            Open
          </button>
        </div>

        <label className="block text-xs">
          <span className="text-muted">Title (required)</span>
          <input
            className="mt-1 w-full rounded-lg border border-border-field bg-bg px-2 py-1.5 text-sm"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
          />
          <span className="text-muted">{title.length}/200</span>
        </label>

        <label className="block text-xs">
          <span className="text-muted">What was decided</span>
          <Textarea value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={1000} rows={3} />
          <span className="text-muted">{summary.length}/1000</span>
        </label>

        <label className="block text-xs">
          <span className="text-muted">Rationale (optional)</span>
          <Textarea value={rationale} onChange={(e) => setRationale(e.target.value)} maxLength={1000} rows={3} />
          <p className="text-muted">Written by a person. NEXUM never infers a rationale.</p>
          <span className="text-muted">{rationale.length}/1000</span>
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs">
            <span className="text-muted">Decided date</span>
            <input
              type="date"
              className="mt-1 w-full rounded-lg border border-border-field bg-bg px-2 py-1.5 text-sm"
              value={decidedAt}
              onChange={(e) => setDecidedAt(e.target.value)}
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
        </div>

        <div className="space-y-2">
          <p className="text-xs text-muted">Linked records</p>
          <div className="relative">
            <Search className="absolute left-2 top-2.5 h-3.5 w-3.5 text-muted" />
            <input
              className="w-full rounded-lg border border-border-field bg-bg py-1.5 pl-7 pr-2 text-sm"
              value={refQuery}
              onChange={(e) => setRefQuery(e.target.value)}
              placeholder="Search records"
            />
          </div>
          <div className="max-h-40 space-y-1 overflow-y-auto">
            {filteredRecords.map((r) => (
              <label key={r.ref_id} className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={refs.includes(r.ref_id)}
                  onChange={() => toggleRef(r.ref_id)}
                />
                <RecordChip refId={r.ref_id} />
                <span className="text-muted">{r.title}</span>
              </label>
            ))}
          </div>
          {refs.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {refs.map((r) => (
                <RecordChip key={r} refId={r} />
              ))}
            </div>
          )}
        </div>

        {error && <p className="text-xs text-evidence-conflicting">{error}</p>}
      </div>
    </Modal>
  )
}
