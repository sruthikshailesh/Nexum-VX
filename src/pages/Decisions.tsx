import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { SearchCheck, Scale } from 'lucide-react'
import { PageHeading } from '@/components/layout/PageHeading'
import { PageContainer } from '@/components/layout/PageLayout'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Select } from '@/components/ui/Select'
import { Skeleton } from '@/components/ui/Skeleton'
import { Tabs } from '@/components/ui/Tabs'
import { Kbd } from '@/components/ui/Kbd'
import { useAuth } from '@/hooks/useAuth'
import { useProjects } from '@/hooks/useProjects'
import { useToast } from '@/hooks/useToast'
import { useWorkspace } from '@/hooks/useWorkspace'
import { pushRecent } from '@/lib/sidebar/recents'
import { useRecordPreview } from '@/hooks/useRecordPreview'
import * as decisionsApi from '@/lib/api/decisions'
import { DecisionCard } from '@/components/decisions/DecisionCard'
import { DecisionDrawer } from '@/components/decisions/DecisionDrawer'
import { DecisionSummary } from '@/components/decisions/DecisionSummary'
import { DecisionTimeline } from '@/components/decisions/DecisionTimeline'
import { ManualDecisionModal } from '@/components/decisions/ManualDecisionModal'
import { isTypingTarget, applyFilters } from '@/components/decisions/helpers'
import { loadRecords } from '@/lib/api/documents'
import { staggerStyle } from '@/lib/motion'
import type { OutputRecord } from '@/lib/outputs'
import type { DecisionItem, DecisionDetail } from '@/lib/api/decisions'

export default function Decisions() {
  const { activeProject } = useProjects()
  const { user } = useAuth()
  const { workspace } = useWorkspace()
  const { toast } = useToast()
  const { openRecord } = useRecordPreview()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const projectId = activeProject?.id ?? null

  const [items, setItems] = useState<DecisionItem[]>([])
  const [counts, setCounts] = useState<decisionsApi.DecisionCounts>(decisionsApi.emptyDecisionCounts())
  const [loading, setLoading] = useState(false)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [statusFilter, setStatusFilter] = useState<DecisionItem['status'] | 'all'>('all')
  const [kindFilter, setKindFilter] = useState<DecisionItem['kind'] | 'all'>('all')
  const [implFilter, setImplFilter] = useState<DecisionItem['implementationStatus'] | 'all'>('all')
  const [search, setSearch] = useState('')
  const [summaryFilter, setSummaryFilter] = useState<'confirmed' | 'review' | 'open' | 'code' | null>(null)

  const [view, setView] = useState<'list' | 'timeline'>(() => {
    try {
      return (localStorage.getItem('nexum:decisions:view') as 'list' | 'timeline') ?? 'list'
    } catch {
      return 'list'
    }
  })

  const [focusedId, setFocusedId] = useState<string | null>(null)
  const [drawerId, setDrawerId] = useState<string | null>(null)
  const [drawerDetail, setDrawerDetail] = useState<DecisionDetail | null>(null)
  const [drawerLoading, setDrawerLoading] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [records, setRecords] = useState<OutputRecord[]>([])
  const [stale, setStale] = useState(false)
  const [lastDetectedAt, setLastDetectedAt] = useState<string | null>(null)

  const [undo, setUndo] = useState<{ id: string; snapshot: DecisionItem } | null>(null)
  const undoTimer = useRef<number | null>(null)

  useEffect(() => {
    try {
      localStorage.setItem('nexum:decisions:view', view)
    } catch {
      /* ignore */
    }
  }, [view])

  // deep link ?d=<id>
  useEffect(() => {
    const d = searchParams.get('d')
    if (d) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDrawerId(d)
    }
  }, [searchParams])

  const load = useCallback(async () => {
    if (!projectId) return
    setLoading(true)
    setError(null)
    try {
      const result = await decisionsApi.listDecisions(projectId, {})
      setItems(result.items)
      setCounts(result.counts)
      setLastDetectedAt(result.counts.lastDetectedAt)
      const staleness = await decisionsApi.getDecisionStaleness(projectId)
      setStale(staleness.stale)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load decisions')
    } finally {
      setLoading(false)
    }
  }, [projectId])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  // load records for manual modal
  useEffect(() => {
    if (!projectId) return
    void loadRecords(projectId)
      .then(setRecords)
      .catch(() => setRecords([]))
  }, [projectId])

  // open drawer when drawerId changes
  useEffect(() => {
    if (!drawerId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDrawerDetail(null)
      return
    }
    let active = true
    setDrawerLoading(true)
    void decisionsApi
      .getDecision(drawerId)
      .then((detail) => {
        if (active) setDrawerDetail(detail)
      })
      .catch((e) => {
        console.error('[decisions] getDecision failed', e)
        if (active) setDrawerDetail(null)
      })
      .finally(() => {
        if (active) setDrawerLoading(false)
      })
    return () => {
      active = false
    }
  }, [drawerId])

  useEffect(() => {
    if (!drawerDetail) return
    pushRecent(window.localStorage, { userId: user?.id ?? null, workspaceId: workspace?.id ?? null }, {
      kind: 'decision',
      id: drawerDetail.id,
      projectId,
      label: drawerDetail.title,
      to: `/decisions?d=${drawerDetail.id}`,
    })
  }, [drawerDetail, projectId, user?.id, workspace?.id])

  const openDrawer = useCallback(
    (id: string) => {
      setDrawerId(id)
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev)
        next.set('d', id)
        return next
      })
    },
    [setSearchParams],
  )

  const closeDrawer = useCallback(() => {
    setDrawerId(null)
    setDrawerDetail(null)
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.delete('d')
      return next
    })
  }, [setSearchParams])

  const handleDetect = useCallback(async () => {
    if (!projectId) return
    setRunning(true)
    try {
      const summary = await decisionsApi.detectProjectDecisions(projectId)
      toast({ title: summary.message, variant: 'success' })
      await load()
    } catch (e) {
      const mapped = decisionsApi.mapDecisionError(e)
      console.error('[decisions] detect failed', e)
      toast({ title: mapped.message, variant: 'error' })
    } finally {
      setRunning(false)
    }
  }, [projectId, toast, load])

  const filteredItems = useMemo(() => {
    let base = items
    // summary tile filter
    if (summaryFilter === 'confirmed') {
      base = base.filter((i) => i.status === 'accepted' && i.kind === 'decided')
    } else if (summaryFilter === 'review') {
      base = base.filter((i) => i.status === 'candidate')
    } else if (summaryFilter === 'open') {
      base = base.filter((i) => i.kind === 'open' && i.status !== 'rejected')
    } else if (summaryFilter === 'code') {
      base = base.filter((i) => i.implementationStatus === 'code_recorded')
    }
    return applyFilters(base, {
      status: statusFilter,
      kind: kindFilter,
      implementation: implFilter,
      search,
    })
  }, [items, summaryFilter, statusFilter, kindFilter, implFilter, search])

  const focused = useMemo(
    () => filteredItems.find((i) => i.id === focusedId) ?? null,
    [filteredItems, focusedId],
  )

  const acceptedDecisions = useMemo(
    () => items.filter((i) => i.status === 'accepted'),
    [items],
  )

  const refresh = useCallback(async () => {
    await load()
    if (drawerId) {
      const detail = await decisionsApi.getDecision(drawerId)
      setDrawerDetail(detail)
    }
  }, [load, drawerId])

  const handleAccept = useCallback(
    async (id: string) => {
      const item = items.find((i) => i.id === id)
      if (!item) return
      // optimistic
      setItems((current) =>
        current.map((i) => (i.id === id ? { ...i, status: 'accepted' as const } : i)),
      )
      setUndo({ id, snapshot: item })
      if (undoTimer.current) window.clearTimeout(undoTimer.current)
      undoTimer.current = window.setTimeout(() => setUndo(null), 10000)
      try {
        await decisionsApi.reviewDecision(id, 'accept')
        toast({ title: 'Accepted', variant: 'success', duration: 10000 })
        await refresh()
      } catch (e) {
        // rollback
        setItems((current) => current.map((i) => (i.id === id ? item : i)))
        const mapped = decisionsApi.mapDecisionError(e)
        console.error('[decisions] accept failed', e)
        toast({ title: mapped.message, variant: 'error' })
        setUndo(null)
      }
    },
    [items, toast, refresh],
  )

  const handleUndo = useCallback(async () => {
    if (!undo) return
    try {
      await decisionsApi.reviewDecision(undo.id, 'restore').catch(() => null)
    } catch {
      /* ignore */
    }
    setUndo(null)
    await refresh()
  }, [undo, refresh])

  const handleReject = useCallback(
    async (id: string, note: string) => {
      const item = items.find((i) => i.id === id)
      if (!item) return
      setItems((current) =>
        current.map((i) => (i.id === id ? { ...i, status: 'rejected' as const, reviewNote: note } : i)),
      )
      try {
        await decisionsApi.reviewDecision(id, 'reject', { note })
        toast({ title: 'Rejected', variant: 'success', duration: 10000 })
        await refresh()
      } catch (e) {
        setItems((current) => current.map((i) => (i.id === id ? item : i)))
        const mapped = decisionsApi.mapDecisionError(e)
        console.error('[decisions] reject failed', e)
        toast({ title: mapped.message, variant: 'error' })
      }
    },
    [items, toast, refresh],
  )

  const handleRestore = useCallback(
    async (id: string) => {
      try {
        await decisionsApi.reviewDecision(id, 'restore')
        toast({ title: 'Restored', variant: 'success' })
        await refresh()
      } catch (e) {
        const mapped = decisionsApi.mapDecisionError(e)
        console.error('[decisions] restore failed', e)
        toast({ title: mapped.message, variant: 'error' })
      }
    },
    [toast, refresh],
  )

  const handleEdit = useCallback(
    async (id: string, fields: { title?: string; summary?: string; rationale?: string; decidedAt?: string; owner?: string }) => {
      try {
        await decisionsApi.updateDecisionFields(id, {
          title: fields.title ?? null,
          summary: fields.summary ?? null,
          rationale: fields.rationale ?? null,
          decidedAt: fields.decidedAt ?? null,
          owner: fields.owner ?? null,
        })
        toast({ title: 'Saved', variant: 'success' })
        await refresh()
      } catch (e) {
        const mapped = decisionsApi.mapDecisionError(e)
        console.error('[decisions] edit failed', e)
        toast({ title: mapped.message, variant: 'error' })
      }
    },
    [toast, refresh],
  )

  const handleSupersede = useCallback(
    async (id: string, targetId: string, note?: string) => {
      try {
        await decisionsApi.reviewDecision(id, 'supersede', { supersededBy: targetId, note: note ?? null })
        toast({ title: 'Superseded', variant: 'success' })
        await refresh()
      } catch (e) {
        const mapped = decisionsApi.mapDecisionError(e)
        console.error('[decisions] supersede failed', e)
        toast({ title: mapped.message, variant: 'error' })
      }
    },
    [toast, refresh],
  )

  const handleManualCreated = useCallback(
    (decisionId: string) => {
      void load()
      if (decisionId) openDrawer(decisionId)
    },
    [load, openDrawer],
  )

  // keyboard nav
  useEffect(() => {
    if (!filteredItems.length) return
    const handler = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (helpOpen || modalOpen) return

      const key = event.key.toLowerCase()
      if (key === 'j' || key === 'k') {
        event.preventDefault()
        const index = filteredItems.findIndex((i) => i.id === focusedId)
        const nextIndex =
          key === 'j'
            ? index < 0
              ? 0
              : Math.min(index + 1, filteredItems.length - 1)
            : index < 0
              ? filteredItems.length - 1
              : Math.max(index - 1, 0)
        setFocusedId(filteredItems[nextIndex].id)
        return
      }

      if (!focused) return
      if (key === 'a') {
        event.preventDefault()
        if (focused.status === 'candidate') void handleAccept(focused.id)
      } else if (key === 'e') {
        event.preventDefault()
        openDrawer(focused.id)
      } else if (key === 'r') {
        event.preventDefault()
        if (focused.status === 'candidate' || focused.status === 'accepted') {
          // reject needs note; open drawer to collect
          openDrawer(focused.id)
        }
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [filteredItems, focusedId, focused, helpOpen, modalOpen, handleAccept, openDrawer])

  if (!projectId) {
    return (
      <div className="space-y-6">
        <PageHeading title="Decisions" description="Decisions found in your records, confirmed by a person." />
        <EmptyState
          icon={Scale}
          title="Select a project"
          description="Decisions are tracked per project. Create a project or load the demo."
          action={
            <div className="flex gap-2">
              <Button onClick={() => navigate('/projects')}>Create project</Button>
              <Button variant="secondary" onClick={() => navigate('/projects')}>
                Load demo project
              </Button>
            </div>
          }
        />
      </div>
    )
  }

  return (
    <PageContainer>
      <PageHeading
        title="Decisions"
        description="Decisions found in your records, confirmed by a person."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => void handleDetect()} loading={running}>
              Detect decisions
            </Button>
            <Button variant="secondary" onClick={() => setModalOpen(true)}>
              Log a decision
            </Button>
          </div>
        }
      />

      {stale && (
        <div className="flex items-center justify-between rounded-lg border border-gold-border bg-gold-soft px-4 py-2 text-sm text-text">
          <span>Records changed since the last decision run. Detect again for current evidence.</span>
          <Button size="sm" variant="secondary" onClick={() => void handleDetect()} loading={running}>
            Detect again
          </Button>
        </div>
      )}

      <DecisionSummary counts={counts} active={summaryFilter} onChange={setSummaryFilter} />

      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={statusFilter}
          onChange={(v) => setStatusFilter(v as typeof statusFilter)}
          aria-label="Filter by status"
          options={[
            { value: 'all', label: 'All statuses' },
            { value: 'candidate', label: 'Candidate' },
            { value: 'accepted', label: 'Accepted' },
            { value: 'rejected', label: 'Rejected' },
            { value: 'superseded', label: 'Superseded' },
          ]}
        />
        <Select
          value={kindFilter}
          onChange={(v) => setKindFilter(v as typeof kindFilter)}
          aria-label="Filter by kind"
          options={[
            { value: 'all', label: 'All kinds' },
            { value: 'decided', label: 'Decided' },
            { value: 'open', label: 'Open' },
          ]}
        />
        <Select
          value={implFilter}
          onChange={(v) => setImplFilter(v as typeof implFilter)}
          aria-label="Filter by implementation"
          options={[
            { value: 'all', label: 'All implementation' },
            { value: 'code_recorded', label: 'Merged code recorded' },
            { value: 'in_progress', label: 'Work in progress' },
            { value: 'none', label: 'No code evidence' },
          ]}
        />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search decisions"
          className="max-w-xs"
        />
        <div className="ml-auto flex items-center gap-2">
          <Tabs
            items={[
              { id: 'list', label: 'List' },
              { id: 'timeline', label: 'Timeline' },
            ]}
            value={view}
            onChange={(v) => setView(v as 'list' | 'timeline')}
            aria-label="View"
          />
          <Button variant="ghost" size="sm" onClick={() => setHelpOpen(true)}>
            Shortcuts
          </Button>
        </div>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : loading && items.length === 0 ? (
        <div className="space-y-3">
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      ) : items.length === 0 ? (
        lastDetectedAt ? (
          <EmptyState
            icon={SearchCheck}
            title="No decisions found"
            description="Searched for decided, agreed, approved, will use, move to, in favour of, and open markers such as 'to be decided'."
            action={
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="text-sm text-primary hover:underline"
              >
                Log a decision manually
              </button>
            }
          />
        ) : (
          <EmptyState
            icon={Scale}
            title="Detect decisions from your records"
            description="NEXUM looks for decision language (decided, agreed, approved, will use, move to, in favour of) and open questions."
            action={
              <div className="flex flex-col items-center gap-2">
                <Button onClick={() => void handleDetect()} loading={running}>
                  Detect decisions
                </Button>
                <button
                  type="button"
                  onClick={() => setModalOpen(true)}
                  className="text-sm text-primary hover:underline"
                >
                  Log a decision manually
                </button>
              </div>
            }
          />
        )
      ) : filteredItems.length === 0 ? (
        <EmptyState
          icon={SearchCheck}
          title="No decisions match these filters"
          description="Clear the filters to see everything."
        />
      ) : view === 'list' ? (
        <ul className="motion-stagger space-y-4" aria-live="polite">
          {filteredItems.map((item, index) => (
            <li key={item.id} style={staggerStyle(index)}>
              <DecisionCard
                item={item}
                selected={focusedId === item.id}
                onOpen={openDrawer}
                onAccept={(id) => void handleAccept(id)}
                onEdit={openDrawer}
                onReject={(id) => openDrawer(id)}
                onSupersede={openDrawer}
                onOpenRef={openRecord}
                onOpenFinding={(id) => navigate(`/findings/${id}`)}
              />
            </li>
          ))}
        </ul>
      ) : (
        <DecisionTimeline
          items={filteredItems}
          selectedId={focusedId}
          onOpen={openDrawer}
          onAccept={(id) => void handleAccept(id)}
          onEdit={openDrawer}
          onReject={(id) => openDrawer(id)}
          onSupersede={openDrawer}
          onOpenRef={openRecord}
          onOpenFinding={(id) => navigate(`/findings/${id}`)}
        />
      )}

      {undo && (
        <div className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-border bg-surface px-4 py-2 shadow-e2">
          <span className="text-sm text-text">Decision accepted.</span>
          <Button size="sm" variant="secondary" onClick={() => void handleUndo()}>
            Undo
          </Button>
        </div>
      )}

      <DecisionDrawer
        open={drawerId !== null}
        decision={drawerDetail}
        loading={drawerLoading}
        onClose={closeDrawer}
        onOpenRef={openRecord}
        onOpenFinding={(id) => navigate(`/findings/${id}`)}
        onAccept={async (id) => {
          await handleAccept(id)
        }}
        onReject={async (id, note) => {
          await handleReject(id, note)
          closeDrawer()
        }}
        onRestore={async (id) => {
          await handleRestore(id)
        }}
        onSaveRationale={async (id, fields) => {
          await handleEdit(id, fields)
        }}
        onSupersede={async (id, targetId, note) => {
          await handleSupersede(id, targetId, note)
        }}
        acceptedDecisions={acceptedDecisions}
      />

      <ManualDecisionModal
        open={modalOpen}
        projectId={projectId}
        records={records}
        onClose={() => setModalOpen(false)}
        onCreated={handleManualCreated}
      />

      <Modal open={helpOpen} onClose={() => setHelpOpen(false)} title="Keyboard shortcuts" size="sm">
        <ul className="space-y-2 text-sm">
          <li className="flex gap-3">
            <Kbd>J / K</Kbd>
            <span className="text-muted">Move between decisions</span>
          </li>
          <li className="flex gap-3">
            <Kbd>A</Kbd>
            <span className="text-muted">Accept the focused decision</span>
          </li>
          <li className="flex gap-3">
            <Kbd>E</Kbd>
            <span className="text-muted">Edit the focused decision</span>
          </li>
          <li className="flex gap-3">
            <Kbd>R</Kbd>
            <span className="text-muted">Reject (opens the drawer)</span>
          </li>
          <li className="flex gap-3">
            <Kbd>Esc</Kbd>
            <span className="text-muted">Close the drawer</span>
          </li>
        </ul>
      </Modal>
    </PageContainer>
  )
}
