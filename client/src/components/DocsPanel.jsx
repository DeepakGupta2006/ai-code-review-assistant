import { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { copyText, docsFileName, downloadText } from '../lib/docs'

const tab = (active) =>
  `rounded-md px-3 py-1 text-sm ${active ? 'bg-brand text-on-brand' : 'bg-raised text-muted hover:text-ink'}`
const action = 'rounded-md bg-raised px-3 py-1 text-sm hover:text-brand disabled:opacity-50'

// The AI's text is rendered as Markdown. Raw HTML is never allowed, and images are removed
// (an image address could be used to leak data), so the preview is safe.
function Preview({ markdown }) {
  return (
    <div className="doc">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        disallowedElements={['img', 'script', 'style', 'iframe']}
        unwrapDisallowed
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noopener noreferrer">
              {children}
            </a>
          ),
        }}
      >
        {markdown}
      </ReactMarkdown>
    </div>
  )
}

export default function DocsPanel({ docs, review, running, error, disabled, onGenerate }) {
  const [view, setView] = useState('preview')
  const [note, setNote] = useState('')
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  function flash(text) {
    setNote(text)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setNote(''), 2500)
  }

  async function copy() {
    flash((await copyText(docs.markdown)) ? 'Copied to clipboard' : 'Could not copy. Select the text and press Ctrl+C.')
  }

  const generate = (label) => (
    <button
      type="button"
      onClick={onGenerate}
      disabled={disabled}
      className="rounded-md bg-brand px-4 py-2 text-sm font-semibold text-on-brand hover:bg-brand-strong disabled:opacity-50"
    >
      {label}
    </button>
  )

  return (
    <section id="docs" aria-label="Documentation" className="mt-8 scroll-mt-4 rounded-md border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Documentation</h2>
        {docs && !running && (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={copy} className={action}>
              Copy Markdown
            </button>
            <button type="button" onClick={() => downloadText(docs.markdown, docsFileName(review))} className={action}>
              Download .md
            </button>
            <button type="button" onClick={onGenerate} disabled={disabled} className={action}>
              Regenerate
            </button>
          </div>
        )}
      </div>

      {note && (
        <p role="status" className="mt-2 text-sm text-brand">
          {note}
        </p>
      )}

      {running && (
        <p role="status" className="mt-3 animate-pulse text-sm text-muted">
          Writing documentation with Gemini. This usually takes 10 to 30 seconds...
        </p>
      )}

      {!running && error && (
        <p role="alert" className="mt-3 text-sm text-accent">
          {error}
        </p>
      )}

      {!running && !docs && (
        <div className="mt-3">
          <p className="mb-3 text-sm text-muted">
            Generate a README-style document for this code: overview, how it works, a reference for every function,
            dependencies and an example. Your code is sent to Google Gemini when you generate it.
          </p>
          {generate('Generate documentation')}
        </div>
      )}

      {docs && !running && (
        <div className="mt-4">
          <div className="mb-4 flex gap-2" role="tablist" aria-label="Documentation view">
            <button type="button" role="tab" aria-selected={view === 'preview'} onClick={() => setView('preview')} className={tab(view === 'preview')}>
              Preview
            </button>
            <button type="button" role="tab" aria-selected={view === 'raw'} onClick={() => setView('raw')} className={tab(view === 'raw')}>
              Markdown
            </button>
          </div>
          {view === 'preview' ? (
            <Preview markdown={docs.markdown} />
          ) : (
            <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap rounded-md border border-line bg-base p-3 text-sm">
              {docs.markdown}
            </pre>
          )}
          <p className="mt-4 text-xs text-muted">
            AI can make mistakes. Read the documentation before you share it.
            {docs.model && ` Model: ${docs.model}.`}
          </p>
        </div>
      )}
    </section>
  )
}
