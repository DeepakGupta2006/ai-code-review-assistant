import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Editor from '@monaco-editor/react'
import { api } from '../lib/api'
import { samples } from '../lib/samples'
import { defineMidnight } from '../lib/monaco'

const MAX_LINES = 1000

export default function NewReview() {
  const navigate = useNavigate()
  const [projectName, setProjectName] = useState('')
  const [language, setLanguage] = useState('javascript')
  const [code, setCode] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const lines = code ? code.split('\n').length : 0
  const tooLong = lines > MAX_LINES

  async function submit(e) {
    e.preventDefault()
    setMessage('')
    if (!code.trim()) return setMessage('Please paste some code first.')
    if (tooLong) return setMessage(`Code is too long. The limit is ${MAX_LINES} lines.`)
    setBusy(true)
    try {
      const { id } = await api('/api/reviews', {
        method: 'POST',
        body: JSON.stringify({ projectName, language, code }),
      })
      navigate(`/reviews/${id}`)
    } catch (err) {
      setMessage(err.message)
      setBusy(false)
    }
  }

  return (
    <section className="max-w-4xl">
      <h2 className="text-2xl font-bold">New review</h2>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <div className="flex flex-wrap gap-4">
          <label className="block flex-1 min-w-48 text-sm text-muted">
            Project name (optional)
            <input
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              maxLength={80}
              placeholder="My assignment"
              className="mt-1 w-full rounded-md bg-raised p-2 text-ink"
            />
          </label>
          <label className="block text-sm text-muted">
            Language
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="mt-1 block rounded-md bg-raised p-2 text-ink"
            >
              <option value="javascript">JavaScript</option>
              <option value="python">Python</option>
            </select>
          </label>
        </div>

        <div className="overflow-hidden rounded-md border border-line">
          <Editor
            height="55vh"
            language={language}
            theme="midnight"
            value={code}
            onChange={(v) => setCode(v ?? '')}
            beforeMount={defineMidnight}
            options={{ minimap: { enabled: false }, fontSize: 14, scrollBeyondLastLine: false, automaticLayout: true }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <button disabled={busy} className="rounded-md bg-brand text-on-brand hover:bg-brand-strong px-4 py-2 font-semibold disabled:opacity-50">
            {busy ? 'Saving...' : 'Review code'}
          </button>
          <button
            type="button"
            onClick={() => setCode(samples[language])}
            className="rounded-md px-3 py-2 text-sm text-muted hover:bg-raised"
          >
            Load sample code
          </button>
          <span className={`text-sm ${tooLong ? 'text-danger' : 'text-muted'}`}>
            {lines} / {MAX_LINES} lines
          </span>
        </div>
        {message && <p className="text-sm text-accent">{message}</p>}
      </form>
    </section>
  )
}
