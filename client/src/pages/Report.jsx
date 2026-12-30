import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import { filterFindings } from '../lib/findings'
import { languageLabel } from '../lib/languages'
import CodeViewer from '../components/CodeViewer'
import FindingList from '../components/FindingList'
import AiPanel from '../components/AiPanel'
import QualityPanel from '../components/QualityPanel'
import DocsPanel from '../components/DocsPanel'
import { ReportSkeleton } from '../components/Skeleton'
import { reviewTitle } from '../lib/reviewTitle'
import { useDocumentTitle } from '../lib/title'

export default function Report() {
  const { id } = useParams()
  const [review, setReview] = useState(null)
  const [error, setError] = useState(null)
  const [attempt, setAttempt] = useState(0)
  useDocumentTitle(review ? `Report: ${reviewTitle(review)}` : 'Report')

  useEffect(() => {
    let cancelled = false
    api(`/api/reviews/${id}`)
      .then((r) => !cancelled && setReview(r))
      .catch((err) => !cancelled && setError({ id, message: err.message }))
    return () => {
      cancelled = true
    }
  }, [id, attempt])

  function retry() {
    setError(null)
    setReview(null)
    setAttempt((a) => a + 1)
  }

  if (error?.id === id) {
    return (
      <section>
        <p className="text-accent">{error.message}</p>
        <div className="mt-4 flex gap-3">
          <button onClick={retry} className="rounded-md bg-brand px-4 py-2 font-semibold text-on-brand hover:bg-brand-strong">
            Try again
          </button>
          <Link to="/" className="rounded-md px-4 py-2 text-muted hover:bg-raised">
            Back to dashboard
          </Link>
        </div>
      </section>
    )
  }
  if (!review || review.id !== id) return <ReportSkeleton />

  return <ReportView key={review.id} review={review} onChange={setReview} />
}

function ReportView({ review, onChange }) {
  const navigate = useNavigate()
  const location = useLocation()
  // "default" means this page was opened directly, so there is nothing to go back to
  const goBack = () => (location.key === 'default' ? navigate('/') : navigate(-1))
  const [filters, setFilters] = useState({ severity: 'all', category: 'all', source: 'all', group: 'severity' })
  const [aiRunning, setAiRunning] = useState(false)
  const [aiError, setAiError] = useState(null)
  const [docsRunning, setDocsRunning] = useState(false)
  const [docsError, setDocsError] = useState(null)
  const [selectedId, setSelectedId] = useState(null)

  const visible = useMemo(() => filterFindings(review.findings, filters), [review.findings, filters])
  const selected = useMemo(() => review.findings.find((f) => f.id === selectedId) || null, [review.findings, selectedId])
  const info = review.static
  const smellCount = review.findings.filter((f) => f.source === 'metrics').length

  async function generateDocs() {
    setDocsRunning(true)
    setDocsError(null)
    try {
      onChange(await api(`/api/reviews/${review.id}/docs`, { method: 'POST' }))
    } catch (err) {
      setDocsError(err.message)
    } finally {
      setDocsRunning(false)
    }
  }

  async function runAi() {
    setAiRunning(true)
    setAiError(null)
    try {
      onChange(await api(`/api/reviews/${review.id}/ai`, { method: 'POST' }))
    } catch (err) {
      setAiError(err.message)
    } finally {
      setAiRunning(false)
    }
  }

  return (
    <section className="max-w-7xl">
      <button type="button" onClick={goBack} className="mb-3 rounded text-sm text-muted hover:text-ink">
        ← Back to dashboard
      </button>
      <h1 className="text-2xl font-bold">{reviewTitle(review)}</h1>
      <p className="mt-1 text-sm text-muted">
        {review.file_name ? `${review.file_name} · ` : ''}
        {languageLabel(review.language)} · saved {new Date(review.created_at).toLocaleString()}
      </p>

      {review.files.length > 1 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {review.files.map((f) => (
            <Link
              key={f.id}
              to={`/reviews/${f.id}`}
              className={`rounded-md px-3 py-1 text-sm ${f.id === review.id ? 'bg-brand text-on-brand' : 'bg-raised text-muted hover:text-ink'}`}
            >
              {f.file_name || 'Pasted code'}
            </Link>
          ))}
        </div>
      )}

      <QualityPanel
        complexity={review.complexity}
        score={review.score}
        smellCount={smellCount}
        onShowSmells={() => {
          setFilters({ ...filters, severity: 'all', category: 'complexity', source: 'all' })
          // The list is far down the page, so scroll to it
          document.getElementById('findings')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
        }}
      />

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {/* min-w-0 lets a column be narrower than its widest line of code, so a long line scrolls inside the code box instead of widening the whole page on a phone */}
        <div className="min-w-0">
          <h2 className="mb-3 text-lg font-semibold">Code</h2>
          <CodeViewer code={review.code} language={review.language} findings={visible} selected={selected} />
        </div>

        <div className="min-w-0">
          <AiPanel ai={review.ai} running={aiRunning} disabled={docsRunning} error={aiError} onRun={runAi} />

          <h2 id="findings" className="mb-3 scroll-mt-4 text-lg font-semibold">
            Findings
          </h2>
          {!info && <p className="mb-4 text-sm text-muted">This review was saved before static analysis was added.</p>}
          {info?.error && <p className="mb-4 text-sm text-accent">The static analysis could not finish. Your code is saved.</p>}
          {info && !info.error && (
            <>
              <p className="mb-4 text-sm text-muted">
                Static analysis: {info.total} findings · checked with {info.ran.join(', ')}
                {info.truncated && ' · showing the 200 most serious'}
                {smellCount > 0 && ` · ${smellCount} code smells`}
              </p>
              {info.skipped?.length > 0 && (
                <p className="mb-4 text-sm text-accent">
                  Skipped: {info.skipped.map((s) => `${s.tool} ${s.reason}`).join('; ')}.
                </p>
              )}
            </>
          )}
          {review.findings.length === 0 ? (
            info &&
            !info.error && (
              <p className="rounded-md border border-line bg-surface p-4 text-brand">
                No problems found by the static tools. Nice work!
              </p>
            )
          ) : (
            <div className="max-h-[70vh] overflow-auto pr-1">
              <FindingList
                all={review.findings}
                visible={visible}
                filters={filters}
                setFilters={setFilters}
                selectedId={selectedId}
                onSelect={setSelectedId}
              />
            </div>
          )}
        </div>
      </div>

      <DocsPanel
        docs={review.docs}
        review={review}
        running={docsRunning}
        disabled={aiRunning}
        error={docsError}
        onGenerate={generateDocs}
      />
    </section>
  )
}
