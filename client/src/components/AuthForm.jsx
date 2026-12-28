import { useState } from 'react'
import { useDocumentTitle } from '../lib/title'

export default function AuthForm({ title, fields, button, onSubmit, extra, initialMessage = '', children }) {
  const [values, setValues] = useState({})
  const [message, setMessage] = useState(initialMessage)
  const [busy, setBusy] = useState(false)
  useDocumentTitle(title)

  async function handleSubmit(e) {
    e.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      setMessage((await onSubmit(values)) || '')
    } catch (err) {
      setMessage(err.message)
    }
    setBusy(false)
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-base text-ink p-4">
      <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-4 rounded-xl bg-surface p-6">
        <h1 className="text-2xl font-bold">{title}</h1>
        {fields.map((f) => (
          <label key={f.name} className="block text-sm text-muted">
            {f.label}
            <input
              type={f.type}
              required
              autoComplete={f.autoComplete}
              minLength={f.type === 'password' ? 8 : undefined}
              onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}
              className="mt-1 w-full rounded-md bg-raised p-2 text-ink"
            />
          </label>
        ))}
        <button disabled={busy} className="w-full rounded-md bg-brand text-on-brand hover:bg-brand-strong p-2 font-semibold disabled:opacity-50">
          {busy ? 'Please wait...' : button}
        </button>
        {extra}
        {message && (
          <p role="alert" className="text-sm text-accent">
            {message}
          </p>
        )}
        <div className="flex justify-between text-sm text-brand">{children}</div>
      </form>
    </main>
  )
}
