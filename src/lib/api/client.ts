import type { PostgrestError } from '@supabase/supabase-js'

export class ApiError extends Error {
  readonly code: string | undefined

  constructor(message: string, code?: string) {
    super(message)
    this.name = 'ApiError'
    this.code = code
  }
}

const MIGRATION_HINT =
  'A database column needed for this action is missing. Run the files in supabase/migrations in filename order in the Supabase SQL editor (006_sources_upload_fields_grants.sql is the upload migration), then reload.'

const FRIENDLY_MESSAGES: Record<string, string> = {
  '42P01':
    'The NEXUM database schema is missing. Run supabase/migrations/001_core_schema.sql in the Supabase SQL editor, then reload.',
  PGRST205:
    'The NEXUM tables are not visible to the API yet. Run the migration, then reload the page.',
  '42501':
    'Your account is not allowed to access this data. Run 006_sources_upload_fields_grants.sql (it grants access to authenticated users) and check that you are signed in.',
  '42703': MIGRATION_HINT,
  PGRST204: MIGRATION_HINT,
}

export function fail(error: PostgrestError): never {
  throw new ApiError(FRIENDLY_MESSAGES[error.code] ?? error.message, error.code)
}

export function getApiErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message
  }

  if (error instanceof Error && error.message) {
    if (error.message === 'Failed to fetch' || error.message.includes('NetworkError')) {
      return 'Could not reach Supabase. Check your connection and project URL.'
    }

    return error.message
  }

  return 'Something went wrong. Please try again.'
}
