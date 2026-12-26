import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { useDocumentTitle } from '../lib/title'

export default function Profile() {
  const [profile, setProfile] = useState(null)
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  useDocumentTitle('Profile')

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

  if (!profile) return <p className="text-muted">{message || 'Loading...'}</p>

  return (
    <section className="max-w-sm">
      <h1 className="text-2xl font-bold">Profile</h1>
      <form onSubmit={save} className="mt-6 space-y-4">
        <label className="block text-sm text-muted">
          Name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            required
            className="mt-1 w-full rounded-md bg-raised p-2 text-ink"
          />
        </label>
        <label className="block text-sm text-muted">
          Email
          <input value={profile.email} disabled className="mt-1 w-full rounded-md bg-surface p-2 text-muted/60" />
        </label>
        <button disabled={busy} className="rounded-md bg-brand text-on-brand hover:bg-brand-strong px-4 py-2 font-semibold disabled:opacity-50">
          {busy ? 'Saving...' : 'Save'}
        </button>
        {message && <p className="text-sm text-accent">{message}</p>}
      </form>
    </section>
  )
}
