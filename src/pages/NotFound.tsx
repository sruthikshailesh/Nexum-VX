import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Illustration } from '@/components/ui/illustrations'

export default function NotFound() {
  const navigate = useNavigate()

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-bg px-4 text-center">
      <div className="text-primary opacity-80">
        <Illustration name="notFound" />
      </div>
      <p className="eyebrow text-text-muted">404</p>
      <h1 className="text-h1 font-semibold tracking-tight text-text">Page not found</h1>
      <p className="max-w-sm text-sm text-text-muted">
        The page you are looking for does not exist or has moved.
      </p>
      <Button onClick={() => navigate('/')}>Back to dashboard</Button>
    </div>
  )
}
