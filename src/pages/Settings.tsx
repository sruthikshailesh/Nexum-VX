import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import { PageHeading } from '@/components/layout/PageHeading'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/Card'
import { Spinner } from '@/components/ui/Spinner'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { useAuth } from '@/hooks/useAuth'
import { useAmbience, type AmbienceLevel } from '@/lib/ambience'
import { cn } from '@/lib/utils'
import { useSupabaseHealth } from '@/hooks/useSupabaseHealth'
import { useToast } from '@/hooks/useToast'
import { useWorkspace } from '@/hooks/useWorkspace'
import { isSupabaseConfigured } from '@/lib/supabase'
import * as analysisApi from '@/lib/api/analysis'
import { diagnoseDemo } from '@/lib/api/demo'
import type { DiagnoseResult } from '@/lib/api/demo'

const AMBIENCE_OPTIONS: Array<{ value: AmbienceLevel; label: string; hint: string }> = [
  { value: 'off', label: 'Off', hint: 'No glyph canvases.' },
  { value: 'subtle', label: 'Subtle', hint: 'Page headers and empty states.' },
  { value: 'rich', label: 'Rich', hint: 'Adds a fixed layer and gold threads.' },
]

export default function Settings() {
  const { user, signOut } = useAuth()
  const { workspace, loading: workspaceLoading, refresh: refreshWorkspace } = useWorkspace()
  const { status, schemaStatus, refresh } = useSupabaseHealth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const [signingOut, setSigningOut] = useState(false)
  const [analysisReachable, setAnalysisReachable] = useState<boolean | null>(null)
  const [analysisChecking, setAnalysisChecking] = useState(false)
  const [diagnosing, setDiagnosing] = useState(false)
  const [diagnoseResult, setDiagnoseResult] = useState<DiagnoseResult | null>(null)
  const [ambience, setAmbience] = useAmbience()
  const reducedMotion = usePrefersReducedMotion()

  const checkAnalysis = async () => {
    setAnalysisChecking(true)
    const ok = await analysisApi.pingAnalysis().catch(() => false)
    setAnalysisReachable(ok)
    setAnalysisChecking(false)
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void checkAnalysis()
  }, [])

  const handleSignOut = async () => {
    setSigningOut(true)
    const result = await signOut()
    setSigningOut(false)

    if (result.error) {
      toast({ title: 'Could not sign out', description: result.error, variant: 'error' })
      return
    }

    toast({ title: 'Signed out', description: 'You have been signed out of NEXUM.' })
    navigate('/login', { replace: true })
  }

  const handleRecheck = () => {
    refresh()
    refreshWorkspace()
  }

  const handleDiagnose = async () => {
    setDiagnosing(true)
    try {
      const result = await diagnoseDemo()
      setDiagnoseResult(result)
      console.log('[diagnose demo]', result)
      toast({
        title: result.ok ? 'Demo diagnosis passed' : 'Demo diagnosis failed',
        description: result.ok
          ? 'All demo load steps passed.'
          : result.steps.find((step) => step.status === 'fail')?.error ?? 'See steps below.',
        variant: result.ok ? 'default' : 'error',
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      console.error('[diagnose demo]', error)
      toast({ title: 'Demo diagnosis failed', description: message, variant: 'error' })
    } finally {
      setDiagnosing(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeading title="Settings" description="Account details, appearance and environment diagnostics." />

      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
          <CardDescription>
            Ambience controls the decorative glyph fields. Text and data are never
            placed on top of them.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div
            role="group"
            aria-label="Ambience"
            className="grid gap-2 sm:grid-cols-3"
          >
            {AMBIENCE_OPTIONS.map((option) => {
              const selected = ambience === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setAmbience(option.value)}
                  className={cn(
                    'rounded-md border px-3 py-2 text-left transition-colors duration-120',
                    selected
                      ? 'border-gold-border bg-gold-soft ring-1 ring-gold-border'
                      : 'border-border bg-bg hover:border-primary-border',
                  )}
                >
                  <span className="block text-sm font-medium text-text">{option.label}</span>
                  <span className="mt-0.5 block text-xs text-muted">{option.hint}</span>
                </button>
              )
            })}
          </div>
          <p className="text-xs text-muted">
            Reduce motion follows your system setting; it is currently{' '}
            <span className="text-text">{reducedMotion ? 'on' : 'off'}</span>. With it on,
            glyph fields render a single static frame and never animate.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Account</CardTitle>
          <CardDescription>{user?.email ?? 'Not signed in'}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-bg px-4 py-3">
            <div>
              <p className="text-sm font-medium text-text">Sign out</p>
              <p className="text-xs text-muted">End this session on this device.</p>
            </div>
            <Button variant="secondary" onClick={handleSignOut} loading={signingOut}>
              Sign out
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <CardTitle>System check</CardTitle>
            <Badge variant="neutral">Dev</Badge>
          </div>
          <CardDescription>Development diagnostics for this app shell.</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="divide-y divide-border text-sm">
            <div className="flex items-center justify-between gap-4 py-3 first:pt-0">
              <dt className="text-muted">Supabase env found</dt>
              <dd>
                <Badge variant={isSupabaseConfigured ? 'verified' : 'conflicting'}>
                  {isSupabaseConfigured ? 'Yes' : 'No'}
                </Badge>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-muted">Supabase reachable</dt>
              <dd>
                {status === 'checking' ? (
                  <span className="flex items-center gap-2 text-xs text-muted">
                    <Spinner size="sm" label="Checking Supabase" />
                    Checking
                  </span>
                ) : (
                  <Badge variant={status === 'reachable' ? 'verified' : 'conflicting'}>
                    {status === 'reachable' ? 'Yes' : 'No'}
                  </Badge>
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-muted">Database schema reachable</dt>
              <dd>
                {schemaStatus === 'checking' ? (
                  <span className="flex items-center gap-2 text-xs text-muted">
                    <Spinner size="sm" label="Checking the database schema" />
                    Checking
                  </span>
                ) : (
                  <Badge variant={schemaStatus === 'reachable' ? 'verified' : 'conflicting'}>
                    {schemaStatus === 'reachable' ? 'Yes' : 'No'}
                  </Badge>
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-muted">Workspace found</dt>
              <dd>
                {workspaceLoading ? (
                  <span className="flex items-center gap-2 text-xs text-muted">
                    <Spinner size="sm" label="Checking your workspace" />
                    Checking
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <Badge variant={workspace ? 'verified' : 'conflicting'}>
                      {workspace ? 'Yes' : 'No'}
                    </Badge>
                    {workspace && (
                      <span className="truncate text-xs text-muted">{workspace.name}</span>
                    )}
                  </span>
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-muted">Analysis service reachable</dt>
              <dd>
                {analysisChecking ? (
                  <span className="flex items-center gap-2 text-xs text-muted">
                    <Spinner size="sm" label="Checking analysis service" />
                    Checking
                  </span>
                ) : (
                  <Badge variant={analysisReachable ? 'verified' : 'conflicting'}>
                    {analysisReachable ? 'Yes' : 'No'}
                  </Badge>
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-muted">Signed in as</dt>
              <dd className="truncate font-mono text-xs text-text">
                {user?.email ?? 'Not signed in'}
              </dd>
            </div>
          </dl>
        </CardContent>
        {import.meta.env.DEV && (
        <div className="space-y-3 border-t border-border px-6 py-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-text">Diagnose demo</p>
              <p className="text-xs text-muted">Runs the demo load steps and reports pass/fail per step.</p>
            </div>
            <Button variant="secondary" size="sm" onClick={handleDiagnose} loading={diagnosing}>
              Diagnose demo
            </Button>
          </div>
          {diagnoseResult && (
            <ul className="space-y-1 text-xs">
              {diagnoseResult.steps.map((step) => (
                <li key={step.name} className="flex items-start gap-2">
                  <span className={step.status === 'pass' ? 'text-green-600' : 'text-red-600'}>
                    {step.status === 'pass' ? 'PASS' : 'FAIL'}
                  </span>
                  <span className="text-text">{step.name}</span>
                  {step.detail && <span className="text-muted">— {step.detail}</span>}
                  {step.error && <span className="text-red-600">— {step.error}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
        )}
        <CardFooter className="justify-between">
          <p className="text-xs text-muted">
            Checks run in your browser against the configured project.
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleRecheck}
            loading={status === 'checking' || schemaStatus === 'checking'}
          >
            <RefreshCw aria-hidden className="h-3.5 w-3.5" />
            Recheck
          </Button>
        </CardFooter>
      </Card>
    </div>
  )
}
