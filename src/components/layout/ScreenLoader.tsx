import { Spinner } from '@/components/ui/Spinner'

interface ScreenLoaderProps {
  label?: string
}

export function ScreenLoader({ label = 'Loading' }: ScreenLoaderProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-bg">
      <Spinner size="lg" label={label} className="text-primary" />
    </div>
  )
}
