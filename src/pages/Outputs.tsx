import { FileOutput } from 'lucide-react'
import { PageHeading } from '@/components/layout/PageHeading'
import { EmptyState } from '@/components/ui/EmptyState'

export default function Outputs() {
  return (
    <div className="space-y-6">
      <PageHeading
        title="Outputs"
        description="Human-approved deliverables generated from verified findings."
      />
      <EmptyState
        icon={FileOutput}
        title="Nothing here yet"
        description="Approved outputs will appear here."
      />
    </div>
  )
}
