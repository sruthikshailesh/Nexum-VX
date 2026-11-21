import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppShell } from '@/components/layout/AppShell'
import { ProtectedRoute } from '@/components/layout/ProtectedRoute'
import { Spinner } from '@/components/ui/Spinner'
import { ToastProvider } from '@/components/ui/Toast'
import { AuthProvider } from '@/lib/AuthProvider'
import { ProjectsProvider } from '@/lib/ProjectsProvider'
import { RecordPreviewProvider } from '@/lib/RecordPreviewProvider'
import { WorkspaceProvider } from '@/lib/WorkspaceProvider'
import { isSupabaseConfigured } from '@/lib/supabase'
import Ask from '@/pages/Ask'
import Dashboard from '@/pages/Dashboard'
import Findings from '@/pages/Findings'
import Login from '@/pages/Login'
import NotFound from '@/pages/NotFound'
import Outputs from '@/pages/Outputs'
import ProjectDetail from '@/pages/ProjectDetail'
import Projects from '@/pages/Projects'
import ResetPassword from '@/pages/ResetPassword'
import Settings from '@/pages/Settings'
import SetupRequired from '@/pages/SetupRequired'
import Signup from '@/pages/Signup'

// The gallery is compiled only in development: in a production build the
// condition folds to false and the dynamic import is dropped.
const DevGallery = import.meta.env.DEV ? lazy(() => import('@/pages/DevGallery')) : null

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/projects" element={<Projects />} />
          <Route path="/projects/:projectId" element={<ProjectDetail />} />
          <Route path="/findings" element={<Findings />} />
          <Route path="/ask" element={<Ask />} />
          <Route path="/outputs" element={<Outputs />} />
          <Route path="/settings" element={<Settings />} />
        </Route>
      </Route>

      {DevGallery && (
        <Route element={<AppShell />}>
          <Route
            path="/dev/gallery"
            element={
              <Suspense
                fallback={
                  <div className="flex justify-center py-16">
                    <Spinner label="Loading the gallery" />
                  </div>
                }
              >
                <DevGallery />
              </Suspense>
            }
          />
        </Route>
      )}

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}

export default function App() {
  if (!isSupabaseConfigured) {
    return <SetupRequired />
  }

  return (
    <AuthProvider>
      <ToastProvider>
        <WorkspaceProvider>
          <ProjectsProvider>
            <RecordPreviewProvider>
              <BrowserRouter>
                <AppRoutes />
              </BrowserRouter>
            </RecordPreviewProvider>
          </ProjectsProvider>
        </WorkspaceProvider>
      </ToastProvider>
    </AuthProvider>
  )
}
