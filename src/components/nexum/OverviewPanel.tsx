import { StateLegend } from '@/components/nexum/StateLegend'
import { Timeline } from '@/components/nexum/Timeline'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { latestActivity, type ProjectOverview } from '@/lib/api/overview'
import { staggerStyle } from '@/lib/motion'
import { recordTypeOrder, recordTypes } from '@/lib/record-types'

interface OverviewPanelProps {
  overview: ProjectOverview
  onOpenRef?: (refId: string) => void
}

export function OverviewPanel({ overview, onOpenRef }: OverviewPanelProps) {
  return (
    <div className="space-y-6">
      <section aria-labelledby="record-types-heading" className="space-y-3">
        <h2 id="record-types-heading" className="text-sm font-semibold text-text">
          Records by type
        </h2>
        <div className="motion-stagger grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {recordTypeOrder.map((type, index) => {
            const meta = recordTypes[type]
            const Icon = meta.icon

            return (
              <Card key={type} style={staggerStyle(index)}>
                <CardContent className="space-y-1 p-4">
                  <Icon aria-hidden className="h-4 w-4 text-muted" />
                  <p className="tabular font-mono text-xl font-semibold text-text">
                    {overview.typeCounts[type]}
                  </p>
                  <p className="text-xs text-muted">{meta.label}</p>
                </CardContent>
              </Card>
            )
          })}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Latest activity</CardTitle>
            <CardDescription>The eight most recent records in this project.</CardDescription>
          </CardHeader>
          <CardContent>
            <Timeline
              items={latestActivity(overview.records)}
              onOpen={onOpenRef}
              emptyMessage="No records yet."
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Knowledge health</CardTitle>
            <CardDescription>
              Findings appear after analysis runs. Analysis arrives in a later phase.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <StateLegend counts={overview.findings} />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
