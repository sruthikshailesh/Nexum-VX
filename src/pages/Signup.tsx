import { useRef, useState, type FormEvent } from 'react'
import { Github, MailCheck } from 'lucide-react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { AuthAlert } from '@/components/auth/AuthAlert'
import { AuthCard } from '@/components/auth/AuthCard'
import { PasswordField } from '@/components/auth/PasswordField'
import { AuthLayout } from '@/components/layout/AuthLayout'
import { ScreenLoader } from '@/components/layout/ScreenLoader'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { useAuth } from '@/hooks/useAuth'
import { signInWithGitHub } from '@/lib/api/auth'
import { MIN_PASSWORD_LENGTH, validateEmail, validatePassword } from '@/lib/auth-validation'

const GITHUB_ENABLED = import.meta.env.VITE_ENABLE_GITHUB_AUTH === 'true'

interface FieldErrors {
  displayName?: string
  email?: string
  password?: string
}

function redirectTarget(state: unknown): string {
  const from = (state as { from?: unknown } | null)?.from
  return typeof from === 'string' && from.startsWith('/') ? from : '/'
}

export default function Signup() {
  const { session, loading, signUp } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const nameRef = useRef<HTMLInputElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)

  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [githubLoading, setGithubLoading] = useState(false)
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null)

  const redirectTo = redirectTarget(location.state)

  if (loading) {
    return <ScreenLoader label="Checking your session" />
  }

  if (session) {
    return <Navigate to={redirectTo} replace />
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const nextErrors: FieldErrors = {
      displayName: displayName.trim() ? undefined : 'Enter your display name.',
      email: validateEmail(email),
      password: validatePassword(password, 'Choose a password.'),
    }

    setFieldErrors(nextErrors)
    setFormError(null)

    if (nextErrors.displayName) {
      nameRef.current?.focus()
      return
    }

    if (nextErrors.email) {
      emailRef.current?.focus()
      return
    }

    if (nextErrors.password) {
      passwordRef.current?.focus()
      return
    }

    const trimmedEmail = email.trim()
    setSubmitting(true)
    const result = await signUp(trimmedEmail, password, displayName.trim())
    setSubmitting(false)

    if (result.error) {
      setFormError(result.error)
      return
    }

    if (result.needsEmailConfirmation) {
      setConfirmationEmail(trimmedEmail)
      return
    }

    navigate(redirectTo, { replace: true })
  }

  const handleGitHub = async () => {
    setFormError(null)
    setGithubLoading(true)
    const result = await signInWithGitHub(`${window.location.origin}${redirectTo}`)

    if (result.error) {
      setFormError(result.error)
      setGithubLoading(false)
    }
  }

  if (confirmationEmail) {
    return (
      <AuthLayout>
        <AuthCard mode="signup">
          <div className="space-y-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface-2 text-evidence-verified">
              <MailCheck aria-hidden className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <h1 className="text-lg font-semibold text-text">Check your email</h1>
              <p className="text-sm text-muted">
                Confirm your address to finish creating the account. We sent a link to{' '}
                <span className="font-mono text-xs text-text">{confirmationEmail}</span>.
              </p>
            </div>
            <p className="text-sm text-muted">
              Follow the link, then sign in with your new password.
            </p>
          </div>
        </AuthCard>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout>
      <AuthCard mode="signup">
        <form className="space-y-4" noValidate onSubmit={handleSubmit}>
          {formError && <AuthAlert message={formError} />}

          <Input
            ref={nameRef}
            label="Display name"
            type="text"
            autoComplete="name"
            placeholder="Asha"
            value={displayName}
            error={fieldErrors.displayName}
            onChange={(event) => {
              setDisplayName(event.target.value)
              setFieldErrors((current) => ({ ...current, displayName: undefined }))
            }}
          />

          <Input
            ref={emailRef}
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            value={email}
            error={fieldErrors.email}
            onChange={(event) => {
              setEmail(event.target.value)
              setFieldErrors((current) => ({ ...current, email: undefined }))
            }}
          />

          <PasswordField
            ref={passwordRef}
            label="Password"
            autoComplete="new-password"
            placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
            value={password}
            showStrength
            hint={`Use at least ${MIN_PASSWORD_LENGTH} characters.`}
            error={fieldErrors.password}
            onChange={(event) => {
              setPassword(event.target.value)
              setFieldErrors((current) => ({ ...current, password: undefined }))
            }}
          />

          <Button type="submit" className="w-full" loading={submitting}>
            Create account
          </Button>

          {GITHUB_ENABLED && (
            <>
              <div className="flex items-center gap-3 py-1" aria-hidden>
                <span className="h-px flex-1 bg-border" />
                <span className="text-[10px] uppercase tracking-[0.18em] text-muted">or</span>
                <span className="h-px flex-1 bg-border" />
              </div>
              <Button
                type="button"
                variant="secondary"
                className="w-full"
                loading={githubLoading}
                onClick={() => void handleGitHub()}
              >
                <Github aria-hidden className="h-4 w-4" />
                Continue with GitHub
              </Button>
            </>
          )}
        </form>
      </AuthCard>
    </AuthLayout>
  )
}
