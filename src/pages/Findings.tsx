import { SearchCheck } from 'lucide-react'
import { PageHeading } from '@/components/layout/PageHeading'
import { EmptyState } from '@/components/ui/EmptyState'

export default function Findings() {
  return (
    <div className="space-y-6">
      <PageHeading
        title="Findings"
        description="Claims reconciled across docs, meetings, issues, pull requests and commits."
      />
      <EmptyState
        icon={SearchCheck}
        title="Nothing here yet"
        description="Reconciled findings will appear here."
      />
    </div>
  )
}
