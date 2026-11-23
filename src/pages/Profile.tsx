import { useEffect, useState } from 'react'
import { PageHeading } from '@/components/layout/PageHeading'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Spinner } from '@/components/ui/Spinner'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { useWorkspace } from '@/hooks/useWorkspace'
import { getApiErrorMessage } from '@/lib/api/client'
import { checkHandleAvailable, getProfile, updateProfile } from '@/lib/api/workspaces'
import type { ProfileRow } from '@/types/database'

const HANDLE_PATTERN = /^[a-z0-9][a-z0-9-]{2,29}$/

export default function Profile() {
  const { user } = useAuth()
  const { workspace } = useWorkspace()
  const { toast } = useToast()

  const [profile, setProfile] = useState<ProfileRow | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [displayName, setDisplayName] = useState('')
  const [handle, setHandle] = useState('')
  const [handleError, setHandleError] = useState<string | null>(null)

  useEffect(() => {
    if (!user) return
    let active = true
    void (async () => {
      try {
        const loaded = await getProfile(user.id)
        if (!active) return
        setProfile(loaded)
        setDisplayName(loaded?.display_name ?? '')
        setHandle(loaded?.handle ?? '')
      } catch (error) {
        console.error('[profile] could not load profile', error)
        if (active) {
          toast({
            title: 'Could not load your profile',
            description: getApiErrorMessage(error),
            variant: 'error',
          })
        }
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [user, toast])

  const handleSave = async () => {
    if (!user) return
    const trimmedName = displayName.trim()
    const trimmedHandle = handle.trim().toLowerCase()

    setHandleError(null)

    if (trimmedHandle && !HANDLE_PATTERN.test(trimmedHandle)) {
      setHandleError('Use 3–30 lowercase letters, numbers or hyphens.')
      return
    }

    setSaving(true)
    try {
      if (trimmedHandle) {
        const available = await checkHandleAvailable(trimmedHandle, user.id)
        if (!available) {
          setHandleError('That handle is already taken.')
          return
        }
      }

      const updated = await updateProfile(user.id, {
        display_name: trimmedName || null,
        handle: trimmedHandle || null,
      })
      setProfile(updated)
      toast({ title: 'Profile saved' })
    } catch (error) {
      console.error('[profile] could not save profile', error)
      toast({
        title: 'Could not save your profile',
        description: getApiErrorMessage(error),
        variant: 'error',
      })
    } finally {
      setSaving(false)
    }
  }

  const displayNameValue = profile?.display_name ?? user?.email?.split('@')[0] ?? 'User'
  const initial = displayNameValue.trim().charAt(0).toUpperCase() || 'U'

  return (
    <div className="space-y-6">
      <PageHeading
        title="Profile"
        description="How you appear across NEXUM."
      />

      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            {profile?.avatar_url ? (
              <img src={profile.avatar_url} alt="" className="h-12 w-12 rounded-full object-cover" />
            ) : (
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/15 text-base font-semibold text-primary">
                {initial}
              </span>
            )}
            <div className="min-w-0">
              <CardTitle>{displayNameValue}</CardTitle>
              <CardDescription>
                {profile?.handle ? `@${profile.handle}` : user?.email ?? 'Not signed in'}
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {loading ? (
            <div className="flex justify-center py-6">
              <Spinner label="Loading your profile" />
            </div>
          ) : (
            <>
              <Input
                label="Display name"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder="Your name"
              />
              <Input
                label="Handle"
                value={handle}
                onChange={(event) => setHandle(event.target.value)}
                placeholder="your-handle"
                hint="Unique across NEXUM. Lowercase letters, numbers and hyphens."
                error={handleError ?? undefined}
              />
              <div className="flex items-center justify-between gap-4">
                <p className="text-xs text-muted">
                  Signed in as <span className="font-mono text-text">{user?.email}</span>
                </p>
                <Button onClick={handleSave} loading={saving}>
                  Save changes
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Workspace</CardTitle>
          <CardDescription>Your active workspace.</CardDescription>
        </CardHeader>
        <CardContent>
          {workspace ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-bg px-4 py-3">
              <div>
                <p className="text-sm font-medium text-text">{workspace.name}</p>
                {workspace.slug && <p className="font-mono text-xs text-muted">{workspace.slug}</p>}
              </div>
              <Badge variant={workspace.kind === 'team' ? 'primary' : 'neutral'}>
                {workspace.kind === 'team' ? 'Team' : 'Personal'}
              </Badge>
            </div>
          ) : (
            <Spinner label="Loading your workspace" />
          )}
        </CardContent>
      </Card>
    </div>
  )
}
