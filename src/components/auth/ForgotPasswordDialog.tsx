import { useEffect, useState, type FormEvent } from 'react'
import { MailCheck } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { requestPasswordReset } from '@/lib/api/auth'
import { validateEmail } from '@/lib/auth-validation'

interface ForgotPasswordDialogProps {
  open: boolean
  onClose: () => void
  initialEmail?: string
}

export function ForgotPasswordDialog({
  open,
  onClose,
  initialEmail = '',
}: ForgotPasswordDialogProps) {
  const [email, setEmail] = useState(initialEmail)
  const [error, setError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (open) {
      setEmail(initialEmail)
      setError(null)
      setFormError(null)
      setSent(false)
      setSubmitting(false)
    }
  }, [open, initialEmail])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const emailError = validateEmail(email)
    setError(emailError ?? null)
    setFormError(null)

    if (emailError) {
      return
    }

    setSubmitting(true)
    const result = await requestPasswordReset(email.trim())
    setSubmitting(false)

    if (result.error) {
      setFormError(result.error)
      return
    }

    setSent(true)
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={sent ? 'Check your email' : 'Reset your password'}
      description={sent ? undefined : 'We will send a reset link to the address on your account.'}
      size="sm"
      footer={
        sent ? (
          <Button onClick={onClose}>Close</Button>
        ) : (
          <>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" form="forgot-password-form" loading={submitting}>
              Send reset link
            </Button>
          </>
        )
      }
    >
      {sent ? (
        <div className="space-y-3">
          <MailCheck aria-hidden className="h-5 w-5 text-evidence-verified" />
          <p className="text-sm text-muted">
            If an account exists for{' '}
            <span className="font-mono text-xs text-text">{email.trim()}</span>, a reset link is on
            its way. Open it to choose a new password.
          </p>
        </div>
      ) : (
        <form id="forgot-password-form" noValidate onSubmit={handleSubmit} className="space-y-3">
          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-evidence-conflicting bg-surface-2 px-3 py-2 text-sm text-evidence-conflicting"
            >
              {formError}
            </div>
          )}

          <Input
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            value={email}
            error={error}
            autoFocus
            onChange={(event) => {
              setEmail(event.target.value)
              setError(undefined)
            }}
          />
        </form>
      )}
    </Modal>
  )
}
