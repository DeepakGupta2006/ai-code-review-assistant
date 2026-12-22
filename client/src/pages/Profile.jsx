import { useEffect, useState } from 'react'
import { api } from '../lib/api'

export default function Profile() {
  const [profile, setProfile] = useState(null)
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api('/api/profile')
      .then((p) => {
        setProfile(p)
        setName(p.name || '')
      })
      .catch((err) => setMessage(err.message))
  }, [])

  async function save(e) {
    e.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      const updated = await api('/api/profile', { method: 'PATCH', body: JSON.stringify({ name }) })
      setProfile(updated)
      setMessage('Saved.')
    } catch (err) {
      setMessage(err.message)
    }
    setBusy(false)
  }

  if (!profile) return <p className="text-slate-400">{message || 'Loading...'}</p>

  return (
    <section className="max-w-sm">
      <h2 className="text-2xl font-bold">Profile</h2>
      <form onSubmit={save} className="mt-6 space-y-4">
        <label className="block text-sm text-slate-300">
          Name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            required
            className="mt-1 w-full rounded-md bg-slate-800 p-2 text-white"
          />
        </label>
        <label className="block text-sm text-slate-300">
          Email
          <input value={profile.email} disabled className="mt-1 w-full rounded-md bg-slate-900 p-2 text-slate-500" />
        </label>
        <button disabled={busy} className="rounded-md bg-indigo-600 px-4 py-2 font-semibold disabled:opacity-50">
          {busy ? 'Saving...' : 'Save'}
        </button>
        {message && <p className="text-sm text-amber-300">{message}</p>}
      </form>
    </section>
  )
}
