import { useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { supabase } from './lib/supabase'
import Layout from './components/Layout'
import Login from './pages/Login'
import Signup from './pages/Signup'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import Dashboard from './pages/Dashboard'
import NewReview from './pages/NewReview'
import Report from './pages/Report'
import Profile from './pages/Profile'
import Leaderboard from './pages/Leaderboard'
import Admin from './pages/Admin'
import NotFound from './pages/NotFound'

export default function App() {
  const [session, setSession] = useState()

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  if (session === undefined) {
    return (
      <div role="status" className="flex min-h-screen items-center justify-center bg-base text-muted">
        Loading...
      </div>
    )
  }

  const guest = (page) => (session ? <Navigate to="/" replace /> : page)

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={guest(<Login />)} />
        <Route path="/signup" element={guest(<Signup />)} />
        <Route path="/forgot-password" element={guest(<ForgotPassword />)} />
        <Route path="/reset-password" element={session ? <ResetPassword /> : <Navigate to="/login" replace />} />
        <Route element={session ? <Layout /> : <Navigate to="/login" replace />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/new" element={<NewReview />} />
          <Route path="/reviews/:id" element={<Report />} />
          <Route path="/leaderboard" element={<Leaderboard />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
