import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { SearchCheck } from 'lucide-react'
import { PageHeading } from '@/components/layout/PageHeading'
import { PageContainer } from '@/components/layout/PageLayout'
import { ReviewQueue } from '@/components/review/ReviewQueue'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { Spinner } from '@/components/ui/Spinner'
import { Button } from '@/components/ui/Button'
import { useProjects } from '@/hooks/useProjects'
import { useToast } from '@/hooks/useToast'
import { useRecordPreview } from '@/hooks/useRecordPreview'
import { beginActivity } from '@/lib/activity'
import * as analysisApi from '@/lib/api/analysis'
import type { FindingWithEvidence } from '@/lib/api/analysis'
import { listLatestReviewsForFindings, type ReviewRecord } from '@/lib/api/reviews'
import { supabase } from '@/lib/supabase'
import type { AnalysisRunRow } from '@/types/database'

export default function Findings() {
  const { activeProject } = useProjects()
  const { toast } = useToast()
  const { openRecord } = useRecordPreview()
  const navigate = useNavigate()
  const projectId = activeProject?.id ?? null

  const [findings, setFindings] = useState<FindingWithEvidence[]>([])
  const [reviews, setReviews] = useState<Map<string, ReviewRecord>>(new Map())
  const [loading, setLoading] = useState(false)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reviewsToken, setReviewsToken] = useState(0)
  const [showResolved, setShowResolved] = useState(false)
  const [stale, setStale] = useState(false)
  const [lastRun, setLastRun] = useState<AnalysisRunRow | null>(null)

  const load = useCallback(async () => {
    if (!projectId) return
    setLoading(true)
    setError(null)
    try {
      const [items, run] = await Promise.all([
        analysisApi.listFindingsWithEvidence(projectId, { includeResolved: showResolved }),
        analysisApi.getLatestRun(projectId),
      ])
      setFindings(items)
      setLastRun(run)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load findings')
    } finally {
      setLoading(false)
    }
  }, [projectId, showResolved])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const findingKey = useMemo(
    () => findings.map((item) => item.finding.id).join(','),
    [findings],
  )

  useEffect(() => {
    if (findings.length === 0) {
      return
    }

    let active = true

    void listLatestReviewsForFindings(findings.map((item) => item.finding.id))
      .then((map) => {
        if (active) setReviews(map)
      })
      .catch((e: unknown) => {
        console.error('[findings] could not load reviews', e)
      })

    return () => {
      active = false
    }
    // The key is the set of finding ids, not the array identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [findingKey, reviewsToken])

  // A record change since the last run means the evidence may be out of date.
  useEffect(() => {
    if (!projectId || !lastRun?.finished_at || !supabase) return

    void supabase
      .from('records')
      .select('updated_at')
      .eq('project_id', projectId)
      .order('updated_at', { ascending: false })
      .limit(1)
      .then(({ data }) => {
        const latest = data?.[0]?.updated_at
        setStale(Boolean(latest && lastRun.finished_at && latest > lastRun.finished_at))
      })
  }, [projectId, lastRun])

  const handleRun = async () => {
    if (!projectId) return
    const endActivity = beginActivity()
    setRunning(true)
    try {
      const res = await analysisApi.runAnalysis(projectId)
      toast({
        title: 'Analysis complete',
        description: `${res.counts.created + res.counts.updated + res.counts.unchanged + res.counts.resolved} findings (${res.counts.created} new, ${res.counts.updated} updated, ${res.counts.resolved} resolved)`,
        variant: 'success',
      })
      await load()
      setReviewsToken((token) => token + 1)
    } catch (e) {
      toast({
        title: 'Analysis failed',
        description: e instanceof Error ? e.message : 'Failed',
        variant: 'error',
      })
    } finally {
      endActivity()
      setRunning(false)
    }
  }

  const reloadAfterReview = useCallback(() => {
    void load()
    setReviewsToken((token) => token + 1)
  }, [load])

  if (!projectId) {
    return (
      <PageContainer>
        <PageHeading title="Findings" description="Select a project to view findings." />
      </PageContainer>
    )
  }

  const recordCount = activeProject?.recordCount ?? 0

  return (
    <PageContainer>
      <PageHeading
        title="Findings"
        description="Claims reconciled across docs, meetings, issues, pull requests and commits."
        action={
          <Button
            onClick={() => void handleRun()}
            loading={running}
            disabled={recordCount < 2}
            title={recordCount < 2 ? 'Need at least 2 records' : undefined}
          >
            Run analysis
          </Button>
        }
      />

      {lastRun && (
        <p className="text-xs text-muted">
          Analysed {formatTime(lastRun.finished_at ?? lastRun.started_at)},{' '}
          {lastRun.record_count ?? 0} records, {findings.length} findings, rules v
          {lastRun.rules_version ?? ''}
        </p>
      )}

      {stale && (
        <div className="flex items-center justify-between rounded-lg border border-gold-border bg-gold-soft px-4 py-2 text-sm text-text">
          <span>Records changed since the last analysis. Run again for current evidence.</span>
          <Button size="sm" variant="secondary" onClick={() => void handleRun()}>
            Run again
          </Button>
        </div>
      )}

      {error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : loading && findings.length === 0 ? (
        <div className="flex justify-center py-12">
          <Spinner label="Loading findings" />
        </div>
      ) : findings.length === 0 ? (
        lastRun ? (
          <EmptyState
            icon={SearchCheck}
            illustration="clean"
            title="No findings from the latest analysis"
            description={`Analysed ${lastRun.record_count ?? 0} records. No rule matched — open the project's Findings tab to see what the rules check.`}
          />
        ) : (
          <EmptyState
            icon={SearchCheck}
            illustration="findings"
            title="Run analysis to compare your records"
            description=""
            action={<Button onClick={() => void handleRun()}>Run analysis</Button>}
          />
        )
      ) : (
        <ReviewQueue
          items={findings}
          loading={loading}
          error={null}
          reviews={reviews}
          onRetry={() => void load()}
          onChanged={reloadAfterReview}
          onStale={reloadAfterReview}
          onOpenDetail={(id) => navigate(`/findings/${id}`)}
          onOpenRef={openRecord}
          showShortcuts
          header={
            <label className="flex items-center gap-2 text-xs text-muted">
              <input
                type="checkbox"
                checked={showResolved}
                onChange={(event) => setShowResolved(event.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              Show resolved findings
            </label>
          }
        />
      )}
    </PageContainer>
  )
}

function formatTime(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  const diff = (Date.now() - d.getTime()) / 1000
  if (diff < 60) return 'just now'
  if (diff < 3600) return `${Math.round(diff / 60)} min ago`
  return d.toLocaleString()
}
