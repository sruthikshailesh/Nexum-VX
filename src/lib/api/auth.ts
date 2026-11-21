import type { AuthResult } from '@/lib/auth-context'
import { getAuthErrorMessage } from '@/lib/errors'
import { requireSupabase } from '@/lib/supabase'

export async function requestPasswordReset(email: string): Promise<AuthResult> {
  try {
    const { error } = await requireSupabase().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    })

    return { error: error ? getAuthErrorMessage(error) : null }
  } catch (error) {
    return { error: getAuthErrorMessage(error) }
  }
}

export async function updatePassword(password: string): Promise<AuthResult> {
  try {
    const { error } = await requireSupabase().auth.updateUser({ password })

    return { error: error ? getAuthErrorMessage(error) : null }
  } catch (error) {
    return { error: getAuthErrorMessage(error) }
  }
}

export async function signInWithGitHub(redirectTo: string): Promise<AuthResult> {
  try {
    const { error } = await requireSupabase().auth.signInWithOAuth({
      provider: 'github',
      options: { redirectTo },
    })

    return { error: error ? getAuthErrorMessage(error) : null }
  } catch (error) {
    return { error: getAuthErrorMessage(error) }
  }
}
