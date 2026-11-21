import {
  AlertCircle,
  FileText,
  GitCommit,
  GitPullRequest,
  ListTodo,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { RecordType } from '@/types/database'

export interface RecordTypeMeta {
  label: string
  icon: LucideIcon
  /** Subtle chip treatment using theme tokens only. */
  chipClassName: string
}

export const recordTypes: Record<RecordType, RecordTypeMeta> = {
  document: {
    label: 'Document',
    icon: FileText,
    chipClassName: 'border-accent bg-surface-2 text-accent',
  },
  meeting: {
    label: 'Meeting',
    icon: Users,
    chipClassName: 'border-primary bg-surface-2 text-primary',
  },
  issue: {
    label: 'Issue',
    icon: AlertCircle,
    chipClassName: 'border-evidence-conflicting bg-surface-2 text-evidence-conflicting',
  },
  task: {
    label: 'Task',
    icon: ListTodo,
    chipClassName: 'border-evidence-partial bg-surface-2 text-evidence-partial',
  },
  pr: {
    label: 'Pull request',
    icon: GitPullRequest,
    chipClassName: 'border-evidence-verified bg-surface-2 text-evidence-verified',
  },
  commit: {
    label: 'Commit',
    icon: GitCommit,
    chipClassName: 'border-border bg-surface-2 text-muted',
  },
}

export const recordTypeOrder: RecordType[] = [
  'document',
  'meeting',
  'issue',
  'task',
  'pr',
  'commit',
]
