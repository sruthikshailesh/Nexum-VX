export const MIN_PASSWORD_LENGTH = 8

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validateEmail(value: string): string | undefined {
  const email = value.trim()

  if (!email) {
    return 'Enter your email address.'
  }

  if (!EMAIL_PATTERN.test(email)) {
    return 'Enter a valid email address.'
  }

  return undefined
}

export function validatePassword(
  value: string,
  emptyMessage = 'Enter your password.',
): string | undefined {
  if (!value) {
    return emptyMessage
  }

  if (value.length < MIN_PASSWORD_LENGTH) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters.`
  }

  return undefined
}

export type PasswordScore = 0 | 1 | 2 | 3 | 4

export const PASSWORD_STRENGTH_LABELS: Record<PasswordScore, string> = {
  0: 'Too short',
  1: 'Weak',
  2: 'Fair',
  3: 'Good',
  4: 'Strong',
}

/** Four-step strength estimate used by the signup/reset meter. */
export function passwordStrength(password: string): PasswordScore {
  if (!password) {
    return 0
  }

  let score = 0

  if (password.length >= MIN_PASSWORD_LENGTH) {
    score += 1
  }

  if (password.length >= 12) {
    score += 1
  }

  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) {
    score += 1
  }

  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) {
    score += 1
  }

  return Math.max(1, Math.min(4, score)) as PasswordScore
}
