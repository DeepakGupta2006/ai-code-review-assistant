import { useEffect, useState } from 'react'

const API = import.meta.env.VITE_API_URL || 'http://localhost:5000'

export default function App() {
  const [status, setStatus] = useState('Checking server...')

  useEffect(() => {
    fetch(`${API}/health`)
      .then((res) => res.json())
      .then((data) => setStatus(data.ok ? 'Server connected' : 'Server error'))
      .catch(() => setStatus('Server not running'))
  }, [])

  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-4 bg-slate-950 text-white">
      <h1 className="text-3xl font-bold">AI Code Review Assistant</h1>
      <p className="text-slate-400">{status}</p>
    </main>
  )
}
