import { useRef, useState, type FormEvent } from 'react'
import { Github } from 'lucide-react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { AuthAlert } from '@/components/auth/AuthAlert'
import { AuthCard } from '@/components/auth/AuthCard'
import { ForgotPasswordDialog } from '@/components/auth/ForgotPasswordDialog'
import { PasswordField } from '@/components/auth/PasswordField'
import { AuthLayout } from '@/components/layout/AuthLayout'
import { ScreenLoader } from '@/components/layout/ScreenLoader'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { useAuth } from '@/hooks/useAuth'
import { signInWithGitHub } from '@/lib/api/auth'
import { validateEmail } from '@/lib/auth-validation'

const GITHUB_ENABLED = import.meta.env.VITE_ENABLE_GITHUB_AUTH === 'true'

interface FieldErrors {
  email?: string
  password?: string
}

function redirectTarget(state: unknown): string {
  const from = (state as { from?: unknown } | null)?.from
  return typeof from === 'string' && from.startsWith('/') ? from : '/'
}

export default function Login() {
  const { session, loading, signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const emailRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [githubLoading, setGithubLoading] = useState(false)
  const [forgotOpen, setForgotOpen] = useState(false)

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
      email: validateEmail(email),
      password: password ? undefined : 'Enter your password.',
    }

    setFieldErrors(nextErrors)
    setFormError(null)

    if (nextErrors.email) {
      emailRef.current?.focus()
      return
    }

    if (nextErrors.password) {
      passwordRef.current?.focus()
      return
    }

    setSubmitting(true)
    const result = await signIn(email.trim(), password)
    setSubmitting(false)

    if (result.error) {
      setFormError(result.error)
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

  return (
    <AuthLayout>
      <AuthCard mode="signin">
        <form className="space-y-4" noValidate onSubmit={handleSubmit}>
          {formError && <AuthAlert message={formError} />}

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
            autoComplete="current-password"
            placeholder="Your password"
            value={password}
            error={fieldErrors.password}
            labelAction={
              <button
                type="button"
                onClick={() => setForgotOpen(true)}
                className="text-xs font-medium text-primary transition-colors hover:text-primary-hover"
              >
                Forgot password?
              </button>
            }
            onChange={(event) => {
              setPassword(event.target.value)
              setFieldErrors((current) => ({ ...current, password: undefined }))
            }}
          />

          <Button type="submit" className="w-full" loading={submitting}>
            Sign in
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

      <ForgotPasswordDialog
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        initialEmail={email}
      />
    </AuthLayout>
  )
}
