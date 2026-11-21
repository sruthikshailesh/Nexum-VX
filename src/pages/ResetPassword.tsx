import { useRef, useState, type FormEvent } from 'react'
import { KeyRound } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { AuthAlert } from '@/components/auth/AuthAlert'
import { AuthCard } from '@/components/auth/AuthCard'
import { PasswordField } from '@/components/auth/PasswordField'
import { AuthLayout } from '@/components/layout/AuthLayout'
import { ScreenLoader } from '@/components/layout/ScreenLoader'
import { Button } from '@/components/ui/Button'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { updatePassword } from '@/lib/api/auth'
import { MIN_PASSWORD_LENGTH, validatePassword } from '@/lib/auth-validation'

interface FieldErrors {
  password?: string
  confirmation?: string
}

export default function ResetPassword() {
  const { session, loading, signOut } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const passwordRef = useRef<HTMLInputElement>(null)
  const confirmationRef = useRef<HTMLInputElement>(null)

  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (loading) {
    return <ScreenLoader label="Checking your reset link" />
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const nextErrors: FieldErrors = {
      password: validatePassword(password, 'Choose a new password.'),
      confirmation: !confirmation
        ? 'Repeat the new password.'
        : confirmation !== password
          ? 'Passwords do not match.'
          : undefined,
    }

    setFieldErrors(nextErrors)
    setFormError(null)

    if (nextErrors.password) {
      passwordRef.current?.focus()
      return
    }

    if (nextErrors.confirmation) {
      confirmationRef.current?.focus()
      return
    }

    setSubmitting(true)
    const result = await updatePassword(password)
    setSubmitting(false)

    if (result.error) {
      setFormError(result.error)
      return
    }

    await signOut()
    toast({
      title: 'Password updated',
      description: 'Sign in with your new password.',
      variant: 'success',
    })
    navigate('/login', { replace: true })
  }

  return (
    <AuthLayout>
      <AuthCard showTabs={false}>
        {!session ? (
          <div className="space-y-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface-2 text-muted">
              <KeyRound aria-hidden className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <h1 className="text-lg font-semibold text-text">Reset link unavailable</h1>
              <p className="text-sm text-muted">
                This reset link is missing or has expired. Request a new one from the sign-in page.
              </p>
            </div>
            <Link
              to="/login"
              className="inline-flex h-9 items-center justify-center rounded-lg border border-border bg-surface px-4 text-sm font-medium text-text transition-colors hover:bg-surface-2"
            >
              Back to sign in
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="space-y-1">
              <h1 className="text-lg font-semibold text-text">Choose a new password</h1>
              <p className="text-sm text-muted">
                Use at least {MIN_PASSWORD_LENGTH} characters. You will be asked to sign in again.
              </p>
            </div>

            {formError && <AuthAlert message={formError} />}

            <form className="space-y-4" noValidate onSubmit={handleSubmit}>
              <PasswordField
                ref={passwordRef}
                label="New password"
                autoComplete="new-password"
                placeholder="New password"
                value={password}
                showStrength
                error={fieldErrors.password}
                onChange={(event) => {
                  setPassword(event.target.value)
                  setFieldErrors((current) => ({ ...current, password: undefined }))
                }}
              />

              <PasswordField
                ref={confirmationRef}
                label="Confirm new password"
                autoComplete="new-password"
                placeholder="Repeat the new password"
                value={confirmation}
                error={fieldErrors.confirmation}
                onChange={(event) => {
                  setConfirmation(event.target.value)
                  setFieldErrors((current) => ({ ...current, confirmation: undefined }))
                }}
              />

              <Button type="submit" className="w-full" loading={submitting}>
                Update password
              </Button>
            </form>
          </div>
        )}
      </AuthCard>
    </AuthLayout>
  )
}
