import { lazy, Suspense, useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigationType } from 'react-router-dom'
import { AppShell } from '@astryxdesign/core/AppShell'
import { Button } from '@astryxdesign/core/Button'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { useAuth } from './AuthContext'
import ErrorBoundary from './components/ErrorBoundary'
import Figure from './components/Figure'
import LoadError from './components/LoadError'
import Navbar from './components/Navbar'
import Page, { Loading } from './components/Page'
import { loginHref } from './nextPage'
import Feed from './pages/Feed'

// Loaded when first opened, to keep the first visit light
const Account = lazy(() => import('./pages/Account'))
const Bookings = lazy(() => import('./pages/Bookings'))
const CreatorProfile = lazy(() => import('./pages/CreatorProfile'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Explore = lazy(() => import('./pages/Explore'))
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'))
const Login = lazy(() => import('./pages/Login'))
const Messages = lazy(() => import('./pages/Messages'))
const Register = lazy(() => import('./pages/Register'))
const ResetPassword = lazy(() => import('./pages/ResetPassword'))

function RequireAuth({ children, creator }) {
  const { user, loading } = useAuth()
  const [wasIn] = useState(!!user) // then they just logged out
  if (loading) return <Loading />
  if (!user) return <Navigate to={wasIn ? '/' : loginHref()} replace />
  if (creator && user.role !== 'creator') return <Navigate to="/" replace />
  return children
}

function NotFound() {
  return (
    <Page>
      <EmptyState icon={<div style={{ width: 260 }}><Figure name="search" /></div>} headingLevel={1} title="Page not found" actions={<Button label="Go home" href="/" variant="primary" />} />
    </Page>
  )
}

const TITLES = {
  '/explore': 'Find creators', '/login': 'Log in', '/register': 'Join', '/forgot-password': 'Forgot password',
  '/reset-password': 'New password', '/account': 'Account', '/bookings': 'Bookings', '/messages': 'Messages', '/studio': 'My studio',
}

/** New pages start at the top and name their browser tab. Going back is left to the browser. */
function usePageChange() {
  const location = useLocation()
  const { pathname } = location
  const kind = useNavigationType()
  useEffect(() => {
    document.title = TITLES[pathname] ? `${TITLES[pathname]} · fovi` : 'Fovi — hire creators'
  }, [pathname])
  useEffect(() => {
    if (kind !== 'POP' && !location.state?.keepScroll) window.scrollTo(0, 0)
  }, [location, kind])
  return pathname
}

export default function App() {
  const pathname = usePageChange()
  const { loading, unreachable } = useAuth()
  if (loading) return <Loading />
  if (unreachable) return <Page><LoadError headingLevel={1} onRetry={() => window.location.reload()} /></Page>
  return (
    <AppShell height="auto" variant="section" topNav={<Navbar />}>
      <ErrorBoundary key={pathname}>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/" element={<Feed />} />
          <Route path="/explore" element={<Explore />} />
          <Route path="/creators/:id" element={<CreatorProfile />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/account" element={<RequireAuth><Account /></RequireAuth>} />
          <Route path="/bookings" element={<RequireAuth><Bookings /></RequireAuth>} />
          <Route path="/messages" element={<RequireAuth><Messages /></RequireAuth>} />
          <Route path="/studio" element={<RequireAuth creator><Dashboard /></RequireAuth>} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      </ErrorBoundary>
    </AppShell>
  )
}
