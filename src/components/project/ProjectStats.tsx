import { Link } from 'react-router-dom'
import { SegmentedBar } from '@/components/ui/SegmentedBar'
import { Skeleton } from '@/components/ui/Skeleton'
import { evidenceSegments } from '@/lib/evidence'
import { formatRelativeTime } from '@/lib/format'
import type { ProjectSummaryData } from '@/lib/api/projects'
import { totalFindings } from '@/lib/api/findings'
import { cn } from '@/lib/utils'
import { projectTabPath } from '@/lib/projectTabs'

interface ProjectStatsProps {
  projectId: string
  summary: ProjectSummaryData | null
  loading: boolean
}

export function ProjectStats({ projectId, summary, loading }: ProjectStatsProps) {
  const findingsTotal = summary ? totalFindings(summary.findings) : 0

  const stats = [
    {
      key: 'records',
      label: 'Records',
      value: summary ? String(summary.recordTotal) : '',
      to: projectTabPath(projectId, 'records'),
    },
    {
      key: 'sources',
      label: 'Sources',
      value: summary ? String(summary.sourceCount) : '',
      to: projectTabPath(projectId, 'records'),
    },
    {
      key: 'findings',
      label: 'Findings',
      value: summary ? String(findingsTotal) : '',
      to: projectTabPath(projectId, 'findings'),
    },
    {
      key: 'documents',
      label: 'Documents',
      value: summary ? String(summary.documents.total) : '',
      to: projectTabPath(projectId, 'outputs'),
    },
    {
      key: 'analysis',
      label: 'Last analysis',
      value: summary
        ? summary.latestRun
          ? `Analysed ${formatRelativeTime(summary.latestRun.finishedAt ?? summary.latestRun.startedAt)}`
          : 'Not analysed yet'
        : '',
      to: projectTabPath(projectId, 'findings'),
      compactValue: true,
    },
  ]

  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {stats.map((stat) => (
        <Link
          key={stat.key}
          to={stat.to}
          className="min-w-0 rounded-xl border border-border bg-surface p-3 transition-colors hover:border-primary-border"
        >
          <dt className="text-[10px] font-medium uppercase tracking-wider text-muted">
            {stat.label}
          </dt>
          <dd className="mt-1 min-w-0">
            {loading ? (
              <Skeleton className="h-5 w-16" />
            ) : !summary ? (
              <span className="block text-sm text-muted">—</span>
            ) : (
              <span
                className={cn(
                  'block truncate tabular-nums text-text',
                  stat.compactValue ? 'text-sm font-medium' : 'text-xl font-semibold',
                )}
              >
                {stat.value}
              </span>
            )}
            {stat.key === 'findings' && summary && (
              <SegmentedBar
                segments={evidenceSegments(summary.findings)}
                label="Findings by state"
                className="mt-2"
              />
            )}
          </dd>
        </Link>
      ))}
    </dl>
  )
}
