import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Editor from '@monaco-editor/react'
import { api } from '../lib/api'
import { samples } from '../lib/samples'
import { LANGUAGES } from '../lib/languages'
import { defineMidnight, monacoTheme } from '../lib/monaco'
import { useEditorFallback } from '../lib/editorMode'
import { PlainCodeInput } from '../components/PlainCode'
import { useTheme } from '../lib/theme'
import FileUpload from '../components/FileUpload'
import { useDocumentTitle } from '../lib/title'

const MAX_LINES = 1000

export default function NewReview() {
  const navigate = useNavigate()
  useDocumentTitle('New review')
  const [theme] = useTheme()
  const { plain, markLoaded } = useEditorFallback()
  const [mode, setMode] = useState('paste')
  const [projectName, setProjectName] = useState('')
  const [language, setLanguage] = useState('javascript')
  const [code, setCode] = useState('')
  const [files, setFiles] = useState([])
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const lines = code ? code.split('\n').length : 0
  const tooLong = lines > MAX_LINES

  function switchMode(next) {
    setMode(next)
    setMessage('')
  }

  async function submit(e) {
    e.preventDefault()
    setMessage('')
    let request
    if (mode === 'paste') {
      if (!code.trim()) return setMessage('Please paste some code first.')
      if (tooLong) return setMessage(`Code is too long. The limit is ${MAX_LINES} lines.`)
      request = () =>
        api('/api/reviews', { method: 'POST', body: JSON.stringify({ projectName, language, code }) })
    } else {
      if (files.length === 0) return setMessage('Please choose at least one file.')
      const form = new FormData()
      form.append('projectName', projectName)
      files.forEach((f) => form.append('files', f))
      request = () => api('/api/reviews/upload', { method: 'POST', body: form })
    }
    setBusy(true)
    try {
      const { id } = await request()
      navigate(`/reviews/${id}`)
    } catch (err) {
      setMessage(err.message)
      setBusy(false)
    }
  }

  const tab = (name, label) => (
    <button
      type="button"
      onClick={() => switchMode(name)}
      className={`rounded-md px-3 py-2 text-sm ${mode === name ? 'bg-brand text-on-brand' : 'text-muted hover:bg-raised'}`}
    >
      {label}
    </button>
  )

  return (
    <section className="max-w-4xl">
      <h1 className="text-2xl font-bold">New review</h1>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <div className="flex gap-2">
          {tab('paste', 'Paste code')}
          {tab('upload', 'Upload files')}
        </div>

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
          {mode === 'paste' && (
            <label className="block text-sm text-muted">
              Language
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="mt-1 block rounded-md bg-raised p-2 text-ink"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {mode === 'paste' ? (
          <>
            <div className="overflow-hidden rounded-md border border-line">
              {plain ? (
                <PlainCodeInput value={code} onChange={setCode} />
              ) : (
              <Editor
                height="55vh"
                language={language}
                theme={monacoTheme(theme)}
                value={code}
                onChange={(v) => setCode(v ?? '')}
                beforeMount={defineMidnight}
                onMount={markLoaded}
                options={{ minimap: { enabled: false }, fontSize: 14, scrollBeyondLastLine: false, automaticLayout: true }}
              />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-4">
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
          </>
        ) : (
          <FileUpload files={files} setFiles={setFiles} setMessage={setMessage} />
        )}

        <button disabled={busy} className="rounded-md bg-brand text-on-brand hover:bg-brand-strong px-4 py-2 font-semibold disabled:opacity-50">
          {busy ? 'Analysing...' : 'Review code'}
        </button>
        {message && <p className="text-sm text-accent">{message}</p>}
      </form>
    </section>
  )
}
