import { MessageSquare } from 'lucide-react'
import { PageHeading } from '@/components/layout/PageHeading'
import { EmptyState } from '@/components/ui/EmptyState'

export default function Ask() {
  return (
    <div className="space-y-6">
      <PageHeading
        title="Ask"
        description="Ask questions grounded in your reconciled project record."
      />
      <EmptyState
        icon={MessageSquare}
        illustration="claims"
        title="Nothing here yet"
        description="Project conversations will appear here."
      />
    </div>
  )
}
