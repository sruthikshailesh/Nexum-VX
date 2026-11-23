import { useEffect, useState } from 'react'
import { listClaims } from '@/lib/api/ai'
import { staggerStyle } from '@/lib/motion'

export function ClaimsTab({ projectId }: { projectId: string }) {
  const [claims, setClaims] = useState<Record<string, unknown>[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const data = await listClaims(projectId)
        if (active) setClaims(data)
      } catch (e) {
        console.error(e)
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [projectId])

  if (loading) return <div className="text-sm text-muted">Loading claims…</div>
  if (claims.length === 0) return <div className="text-sm text-muted">Run AI analysis to extract claims.</div>

  return (
    <div className="motion-stagger space-y-3">
      {claims.map((c, index) => (
        <div
          key={String(c.id)}
          className="rounded-lg border border-border bg-surface p-3"
          style={staggerStyle(index)}
        >
          <div className="flex items-center gap-2 text-xs">
            <span className="rounded-sm bg-primary-fill px-2 py-0.5 text-primary">
              {String(c.state ?? '')}
            </span>
            <span className="rounded bg-surface-2 px-2 py-0.5">{String(c.kind ?? '')}</span>
            <span className="rounded bg-surface-2 px-2 py-0.5">{String(c.assertion ?? '')}</span>
            <span className="text-muted">{String(c.subject ?? '')}</span>
          </div>
          <div className="mt-1 text-sm text-text">{String(c.statement ?? '')}</div>
          {c.excerpt ? <div className="mt-1 text-xs italic text-muted">“{String(c.excerpt)}”</div> : null}
        </div>
      ))}
    </div>
  )
}