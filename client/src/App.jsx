import { useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { supabase } from './lib/supabase'
import Login from './pages/Login'
import Signup from './pages/Signup'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import Home from './pages/Home'

export default function App() {
  const [session, setSession] = useState()

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  if (session === undefined) return null

  const guest = (page) => (session ? <Navigate to="/" replace /> : page)
  const user = (page) => (session ? page : <Navigate to="/login" replace />)

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={user(<Home session={session} />)} />
        <Route path="/login" element={guest(<Login />)} />
        <Route path="/signup" element={guest(<Signup />)} />
        <Route path="/forgot-password" element={guest(<ForgotPassword />)} />
        <Route path="/reset-password" element={user(<ResetPassword />)} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
