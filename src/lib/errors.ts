const AUTH_ERROR_MESSAGES: Record<string, string> = {
  'Invalid login credentials': 'Incorrect email or password.',
  'Email not confirmed': 'Confirm your email address before signing in.',
  'User already registered': 'An account with this email already exists.',
  'Password should be at least 6 characters': 'Use a password with at least 6 characters.',
  'Signups not allowed for this instance': 'Sign-ups are disabled for this project.',
  'Email rate limit exceeded': 'Too many attempts. Wait a moment and try again.',
  'New password should be different from the old password':
    'Choose a password you have not used before.',
}

export function getAuthErrorMessage(error: unknown): string {
  if (!(error instanceof Error) || !error.message) {
    return 'Authentication failed. Please try again.'
  }

  const mapped = AUTH_ERROR_MESSAGES[error.message]

  if (mapped) {
    return mapped
  }

  if (error.message === 'Failed to fetch' || error.message.includes('NetworkError')) {
    return 'Could not reach Supabase. Check your connection and your project URL.'
  }

  return error.message
}
