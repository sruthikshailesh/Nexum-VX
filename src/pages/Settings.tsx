import { useState } from 'react'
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
import { useAuth } from '@/hooks/useAuth'
import { useSupabaseHealth } from '@/hooks/useSupabaseHealth'
import { useToast } from '@/hooks/useToast'
import { useWorkspace } from '@/hooks/useWorkspace'
import { isSupabaseConfigured } from '@/lib/supabase'

export default function Settings() {
  const { user, signOut } = useAuth()
  const { workspace, loading: workspaceLoading, refresh: refreshWorkspace } = useWorkspace()
  const { status, schemaStatus, refresh } = useSupabaseHealth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const [signingOut, setSigningOut] = useState(false)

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

  return (
    <div className="space-y-6">
      <PageHeading title="Settings" description="Account details and environment diagnostics." />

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
            <Badge variant="accent">Dev</Badge>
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
              <dt className="text-muted">Signed in as</dt>
              <dd className="truncate font-mono text-xs text-text">
                {user?.email ?? 'Not signed in'}
              </dd>
            </div>
          </dl>
        </CardContent>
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
