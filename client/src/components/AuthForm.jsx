import { useState } from 'react'

export default function AuthForm({ title, fields, button, onSubmit, children }) {
  const [values, setValues] = useState({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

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
    <main className="min-h-screen flex items-center justify-center bg-slate-950 text-white p-4">
      <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-4 rounded-xl bg-slate-900 p-6">
        <h1 className="text-2xl font-bold">{title}</h1>
        {fields.map((f) => (
          <label key={f.name} className="block text-sm text-slate-300">
            {f.label}
            <input
              type={f.type}
              required
              minLength={f.type === 'password' ? 8 : undefined}
              onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}
              className="mt-1 w-full rounded-md bg-slate-800 p-2 text-white"
            />
          </label>
        ))}
        <button disabled={busy} className="w-full rounded-md bg-indigo-600 p-2 font-semibold disabled:opacity-50">
          {busy ? 'Please wait...' : button}
        </button>
        {message && <p className="text-sm text-amber-300">{message}</p>}
        <div className="flex justify-between text-sm text-indigo-300">{children}</div>
      </form>
    </main>
  )
}
