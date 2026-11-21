import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { ScreenLoader } from '@/components/layout/ScreenLoader'
import { useAuth } from '@/hooks/useAuth'

export function ProtectedRoute() {
  const { session, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return <ScreenLoader label="Checking your session" />
  }

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  return <Outlet />
}
