import { AlertTriangle } from 'lucide-react'
import { Wordmark } from '@/components/layout/Wordmark'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { missingSupabaseVars } from '@/lib/supabase'

export default function SetupRequired() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4 py-12">
      <div className="w-full max-w-xl space-y-6">
        <div className="flex items-center justify-between">
          <Wordmark />
          <span className="font-mono text-xs uppercase tracking-[0.2em] text-muted">
            setup required
          </span>
        </div>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <AlertTriangle aria-hidden className="h-4 w-4 text-accent" />
              <CardTitle>Connect Supabase to continue</CardTitle>
            </div>
            <CardDescription>
              NEXUM uses Supabase for authentication. Add your project credentials to a local .env
              file and restart the dev server.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <ol className="list-decimal space-y-2 pl-5 text-sm text-muted">
              <li>Copy .env.example to .env in the project root.</li>
              <li>
                Open your Supabase dashboard, then Project Settings and API, and copy the project
                URL and anon public key.
              </li>
              <li>Paste both values into .env and restart the dev server.</li>
            </ol>

            <pre className="overflow-x-auto rounded-lg border border-border bg-bg p-4 font-mono text-xs leading-relaxed text-text">
              {`VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key`}
            </pre>

            <div className="space-y-2">
              <p className="text-xs uppercase tracking-[0.18em] text-muted">Missing variables</p>
              <ul className="space-y-1">
                {missingSupabaseVars.map((name) => (
                  <li key={name} className="font-mono text-xs text-evidence-conflicting">
                    {name}
                  </li>
                ))}
              </ul>
            </div>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-muted">
          The app starts automatically once both variables are present. Never commit .env.
        </p>
      </div>
    </div>
  )
}
