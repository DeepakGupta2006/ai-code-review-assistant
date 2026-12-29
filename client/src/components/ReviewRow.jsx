import { useState } from 'react'
import { Link } from 'react-router-dom'
import { GRADE_TEXT, formatDate } from '../lib/history'
import { reviewTitle } from '../lib/reviewTitle'
import { languageLabel } from '../lib/languages'

const COUNT_STYLE = { critical: 'text-danger', high: 'text-danger', medium: 'text-accent', low: 'text-muted' }

export default function ReviewRow({ item, onDelete }) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function remove() {
    setBusy(true)
    setError(null)
    try {
      await onDelete(item)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  const counts = Object.entries(item.counts).filter(([, n]) => n > 0)
  const title = reviewTitle(item)

  return (
    <li className="rounded-md border border-line bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <Link to={`/reviews/${item.id}`} className="block truncate text-lg font-semibold hover:text-brand">
            {title}
          </Link>
          <p className="mt-1 text-sm text-muted">
            {item.file_name && item.file_name !== title && `${item.file_name} · `}
            {languageLabel(item.language)} · {formatDate(item.created_at)}
          </p>
          {item.snippet && <p className="mt-2 text-sm">{item.snippet}…</p>}
          <p className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            {counts.length === 0 ? (
              <span className="text-muted">No findings</span>
            ) : (
              counts.map(([severity, n]) => (
                <span key={severity} className={`rounded bg-raised px-2 py-0.5 ${COUNT_STYLE[severity]}`}>
                  {severity} {n}
                </span>
              ))
            )}
            {item.ai && <span className="rounded bg-brand/20 px-2 py-0.5 font-semibold text-brand">AI reviewed</span>}
            {item.docs && <span className="rounded bg-raised px-2 py-0.5 text-muted">Docs</span>}
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center justify-between gap-3 sm:w-auto sm:flex-col sm:items-end">
          {item.score === null ? (
            <p className="text-sm text-muted">No score</p>
          ) : (
            <p className="flex items-baseline gap-2" aria-label={`Score ${item.score} out of 100, ${item.grade}`}>
              <span className="text-3xl font-bold">{item.score}</span>
              <span className={`text-sm font-semibold ${GRADE_TEXT[item.grade] || ''}`}>{item.grade}</span>
            </p>
          )}

          {confirming ? (
            <div role="group" aria-label="Confirm delete" className="flex flex-wrap items-center gap-2 text-sm sm:justify-end">
              <span>Delete this review?</span>
              <button
                type="button"
                onClick={remove}
                disabled={busy}
                className="rounded-md bg-danger px-3 py-1 font-semibold text-on-brand disabled:opacity-50"
              >
                {busy ? 'Deleting...' : 'Yes, delete'}
              </button>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                disabled={busy}
                className="rounded-md bg-raised px-3 py-1 text-muted hover:text-ink disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-sm">
              <Link to={`/reviews/${item.id}`} className="rounded-md bg-raised px-3 py-1 hover:text-brand">
                Open
              </Link>
              <button type="button" onClick={() => setConfirming(true)} className="rounded-md bg-raised px-3 py-1 text-muted hover:text-danger">
                Delete
              </button>
            </div>
          )}
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-accent">
          {error}
        </p>
      )}
    </li>
  )
}
