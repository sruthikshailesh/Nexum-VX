import { useRef, useState, type FormEvent } from 'react'
import { MailCheck } from 'lucide-react'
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

function GitHubIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.05 11.05 0 0 1 5.8 0c2.2-1.49 3.17-1.18 3.17-1.18.64 1.59.24 2.76.12 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.7 5.39-5.26 5.68.41.36.78 1.06.78 2.14v3.18c0 .31.21.68.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  )
}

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
                <GitHubIcon aria-hidden className="h-4 w-4" />
                Continue with GitHub
              </Button>
            </>
          )}
        </form>
      </AuthCard>
    </AuthLayout>
  )
}
