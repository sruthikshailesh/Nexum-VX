import type { ReactNode } from 'react'
import { PageHeader } from '@/components/ui/PageHeader'

interface PageHeadingProps {
  eyebrow?: string
  title: string
  description?: string
  action?: ReactNode
}

/** Backwards-compatible wrapper; new pages use PageHeader directly. */
export function PageHeading({ eyebrow, title, description, action }: PageHeadingProps) {
  return <PageHeader eyebrow={eyebrow} title={title} description={description} actions={action} />
}
