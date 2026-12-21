import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const API = import.meta.env.VITE_API_URL || 'http://localhost:5000'

export default function Home({ session }) {
  const [text, setText] = useState('Loading profile...')

  useEffect(() => {
    fetch(`${API}/api/profile`, { headers: { Authorization: `Bearer ${session.access_token}` } })
      .then(async (res) => {
        const data = await res.json()
        setText(res.ok ? `Welcome, ${data.name || data.email}` : data.error)
      })
      .catch(() => setText('Server not running'))
  }, [session.access_token])

  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-4 bg-slate-950 text-white">
      <h1 className="text-3xl font-bold">AI Code Review Assistant</h1>
      <p className="text-slate-400">{text}</p>
      <button onClick={() => supabase.auth.signOut()} className="rounded-md bg-indigo-600 px-4 py-2">Log out</button>
    </main>
  )
}
