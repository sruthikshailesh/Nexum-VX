import { Link } from 'react-router-dom'
import { Scale } from 'lucide-react'
import { PageHeading } from '@/components/layout/PageHeading'
import { EmptyState } from '@/components/ui/EmptyState'

export default function Decisions() {
  return (
    <div className="space-y-6">
      <PageHeading
        title="Decisions"
        description="Decisions tracked across the active project."
      />
      <EmptyState
        icon={Scale}
        title="Decisions are not built yet"
        description="Decision records live with project records for now. This page will collect them in a later release."
        action={
          <Link
            to="/projects"
            className="text-sm font-medium text-primary transition-colors hover:text-primary-hover"
          >
            Go to projects
          </Link>
        }
      />
    </div>
  )
}
