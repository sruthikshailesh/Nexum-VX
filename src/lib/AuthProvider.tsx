import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { AuthContext, type AuthContextValue, type AuthResult } from '@/lib/auth-context'
import { getAuthErrorMessage } from '@/lib/errors'
import { requireSupabase } from '@/lib/supabase'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const client = requireSupabase()
    let active = true

    void (async () => {
      try {
        const { data, error } = await client.auth.getSession()

        if (!active) {
          return
        }

        if (error) {
          console.error('Failed to load the Supabase session:', error.message)
        }

        setSession(data.session)
      } catch (error) {
        console.error('Failed to load the Supabase session:', error)
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    })()

    const { data: listener } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) {
        return
      }

      setSession(nextSession)
      setLoading(false)
    })

    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [])

  const signIn = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    try {
      const { error } = await requireSupabase().auth.signInWithPassword({ email, password })

      return { error: error ? getAuthErrorMessage(error) : null }
    } catch (error) {
      return { error: getAuthErrorMessage(error) }
    }
  }, [])

  const signUp = useCallback(
    async (email: string, password: string, displayName?: string): Promise<AuthResult> => {
      try {
        const { data, error } = await requireSupabase().auth.signUp({
          email,
          password,
          options: displayName ? { data: { display_name: displayName } } : undefined,
        })

        return {
          error: error ? getAuthErrorMessage(error) : null,
          needsEmailConfirmation: !error && !data.session,
        }
      } catch (error) {
        return { error: getAuthErrorMessage(error) }
      }
    },
    [],
  )

  const signOut = useCallback(async (): Promise<AuthResult> => {
    try {
      const { error } = await requireSupabase().auth.signOut()

      return { error: error ? getAuthErrorMessage(error) : null }
    } catch (error) {
      return { error: getAuthErrorMessage(error) }
    }
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      loading,
      signIn,
      signUp,
      signOut,
    }),
    [session, loading, signIn, signUp, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
