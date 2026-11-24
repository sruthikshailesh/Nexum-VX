import { Link } from 'react-router-dom'
import { FileOutput } from 'lucide-react'
import { PageHeading } from '@/components/layout/PageHeading'
import { PageContainer } from '@/components/layout/PageLayout'
import { OutputsTab } from '@/components/project/OutputsTab'
import { EmptyState } from '@/components/ui/EmptyState'
import { Spinner } from '@/components/ui/Spinner'
import { useProjects } from '@/hooks/useProjects'

export default function Outputs() {
  const { activeProject, loading } = useProjects()

  if (loading) {
    return (
      <div className="flex justify-center rounded-xl border border-border bg-surface py-16">
        <Spinner label="Loading outputs" />
      </div>
    )
  }

  return (
    <PageContainer>
      <PageHeading
        title="Outputs"
        description={
          activeProject
            ? `Documents generated from reviewed findings in ${activeProject.name}.`
            : 'Documents generated from reviewed findings.'
        }
      />

      {activeProject ? (
        <OutputsTab projectId={activeProject.id} />
      ) : (
        <EmptyState
          icon={FileOutput}
          illustration="outputs"
          title="No active project"
          description="Open a project first. Outputs are generated from that project's reviewed findings."
          action={
            <Link
              to="/projects"
              className="inline-flex h-9 items-center justify-center rounded-lg border border-border bg-surface px-4 text-sm font-medium text-text transition-colors hover:bg-surface-2"
            >
              Open projects
            </Link>
          }
        />
      )}
    </PageContainer>
  )
}
