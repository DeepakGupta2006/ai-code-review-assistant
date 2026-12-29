import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { useDocumentTitle } from '../lib/title'

export default function Profile() {
  const [profile, setProfile] = useState(null)
  const [name, setName] = useState('')
  const [onBoard, setOnBoard] = useState(false)
  const [notify, setNotify] = useState(false)
  const [testing, setTesting] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  useDocumentTitle('Profile')

  useEffect(() => {
    api('/api/profile')
      .then((p) => {
        setProfile(p)
        setName(p.name || '')
        setOnBoard(Boolean(p.show_on_leaderboard))
        setNotify(Boolean(p.email_notifications))
      })
      .catch((err) => setMessage(err.message))
  }, [])

  async function save(e) {
    e.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      const updated = await api('/api/profile', { method: 'PATCH', body: JSON.stringify({ name, showOnLeaderboard: onBoard, emailNotifications: notify }) })
      setProfile(updated)
      setMessage('Saved.')
    } catch (err) {
      setMessage(err.message)
    }
    setBusy(false)
  }

  async function sendTest() {
    setTesting(true)
    setMessage('')
    try {
      await api('/api/profile/test-email', { method: 'POST' })
      setMessage(`Test email sent to ${profile.email}. Check your inbox and spam folder.`)
    } catch (err) {
      setMessage(err.message)
    }
    setTesting(false)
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
        <label className="flex items-start gap-2 text-sm text-muted">
          <input type="checkbox" checked={onBoard} onChange={(e) => setOnBoard(e.target.checked)} className="mt-1" />
          <span>
            Show me on the leaderboard
            <span className="block text-xs">Others will see your name, average score and number of reviews. Never your code or email. Off by default.</span>
          </span>
        </label>
        <div className="text-sm text-muted">
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              checked={notify}
              disabled={!profile.mail_available}
              onChange={(e) => setNotify(e.target.checked)}
              className="mt-1"
            />
            <span>
              Email me when a review is finished
              <span className="block text-xs">
                {profile.mail_available
                  ? 'One short email with the score and a link. Off by default.'
                  : 'Not available yet: email is not set up on the server.'}
              </span>
            </span>
          </label>
          {profile.mail_available && (
            <button type="button" onClick={sendTest} disabled={testing} className="mt-2 text-xs underline hover:text-ink disabled:opacity-50">
              {testing ? 'Sending...' : 'Send me a test email'}
            </button>
          )}
        </div>
        <button disabled={busy} className="rounded-md bg-brand text-on-brand hover:bg-brand-strong px-4 py-2 font-semibold disabled:opacity-50">
          {busy ? 'Saving...' : 'Save'}
        </button>
        {message && <p className="text-sm text-accent">{message}</p>}
      </form>
    </section>
  )
}
