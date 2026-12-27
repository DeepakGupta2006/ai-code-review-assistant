import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../lib/api'
import ReviewRow from '../components/ReviewRow'
import Insights from '../components/Charts'
import { ListSkeleton } from '../components/Skeleton'
import { useDocumentTitle } from '../lib/title'
import {
  AI_OPTIONS, GRADE_OPTIONS, LANGUAGE_OPTIONS, SORT_OPTIONS,
  PAGE_SIZE, apiQuery, filtersFromParams, hasActiveFilters, paramsFromFilters,
} from '../lib/history'

const field = 'mt-1 block w-full rounded-md bg-raised p-2 text-sm text-ink'

function Select({ label, value, options, onChange }) {
  return (
    <label className="block text-xs text-muted">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)} className={field}>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
  )
}

function Stat({ label, value }) {
  return (
    <div className="rounded-md border border-line bg-surface p-3 sm:p-4">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 text-xl font-bold sm:text-2xl">{value}</dd>
    </div>
  )
}

export default function Dashboard() {
  const [params, setParams] = useSearchParams()
  useDocumentTitle('Dashboard')
  const filters = useMemo(() => filtersFromParams(params), [params])
  const [search, setSearch] = useState(filters.q) // what is typed in the box
  const [data, setData] = useState(null)
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState('')
  const [reload, setReload] = useState(0)
  const query = apiQuery(filters)

  const update = useCallback(
    (changes, { replace = false } = {}) => {
      // Changing a filter goes back to page 1. Changing the page keeps the filters.
      const next = { ...filters, ...(changes.page ? {} : { page: 1 }), ...changes }
      setParams(paramsFromFilters(next), { replace })
    },
    [filters, setParams],
  )

  // Typing in the search box waits a moment, so we do not search on every key
  useEffect(() => {
    if (search.trim() === filters.q) return undefined
    const timer = setTimeout(() => update({ q: search.trim() }), 300)
    return () => clearTimeout(timer)
  }, [search, filters.q, update])

  // Load the list. An answer that arrives late for an old search is ignored.
  useEffect(() => {
    let cancelled = false
    api(`/api/reviews?${query}`)
      .then((result) => {
        if (cancelled) return
        setData(result)
        setError(null)
        setLoading(false)
        // The server moved us to a page that exists (for example after the last review on a page was deleted)
        if (result.page !== filters.page) update({ page: result.page }, { replace: true })
      })
      .catch((err) => {
        if (cancelled) return
        setError(err.message)
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, reload])

  useEffect(() => {
    let cancelled = false
    api('/api/reviews/stats')
      .then((s) => !cancelled && setStats(s))
      .catch(() => !cancelled && setStats(null)) // the numbers are a bonus, so a failure is not shown
    return () => {
      cancelled = true
    }
  }, [reload])

  function refresh() {
    setLoading(true)
    setError(null)
    setReload((n) => n + 1)
  }

  async function remove(item) {
    await api(`/api/reviews/${item.id}`, { method: 'DELETE' })
    setNotice('Review deleted.')
    refresh()
  }

  function clearFilters() {
    setSearch('')
    setParams(new URLSearchParams())
  }

  const active = hasActiveFilters(filters)
  const first = data && data.total > 0 ? (data.page - 1) * PAGE_SIZE + 1 : 0
  const last = data ? first + data.items.length - 1 : 0

  return (
    <section className="max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <Link to="/new" className="rounded-md bg-brand px-4 py-2 font-semibold text-on-brand hover:bg-brand-strong">
          New review
        </Link>
      </div>

      {stats && stats.total > 0 && (
        <dl className="mt-6 grid grid-cols-3 gap-2 sm:gap-3">
          <Stat label="Reviews" value={stats.total} />
          <Stat label="Average score" value={stats.average_score ?? 'No scores yet'} />
          <Stat label="AI reviewed" value={stats.ai_reviewed} />
        </dl>
      )}

      {stats && <Insights stats={stats} />}

      <form role="search" onSubmit={(e) => e.preventDefault()} className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <label className="col-span-2 block text-xs text-muted lg:col-span-5">
          Search
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Project name, file name or text from the AI summary"
            maxLength={60}
            className={field}
          />
        </label>
        <Select label="Language" value={filters.language} options={LANGUAGE_OPTIONS} onChange={(v) => update({ language: v })} />
        <Select label="Score" value={filters.grade} options={GRADE_OPTIONS} onChange={(v) => update({ grade: v })} />
        <Select label="AI review" value={filters.ai} options={AI_OPTIONS} onChange={(v) => update({ ai: v })} />
        <Select label="Sort by" value={filters.sort} options={SORT_OPTIONS} onChange={(v) => update({ sort: v })} />
        {active && (
          <button type="button" onClick={clearFilters} className="self-end rounded-md bg-raised px-3 py-2 text-sm text-muted hover:text-ink">
            Clear filters
          </button>
        )}
      </form>

      {notice && (
        <p role="status" className="mt-4 text-sm text-brand">
          {notice}
        </p>
      )}

      {error && (
        <div role="alert" className="mt-6 rounded-md border border-line bg-surface p-4">
          <p className="text-accent">{error}</p>
          <button type="button" onClick={refresh} className="mt-3 rounded-md bg-brand px-4 py-2 text-sm font-semibold text-on-brand hover:bg-brand-strong">
            Try again
          </button>
        </div>
      )}

      {!data && loading && <ListSkeleton label="Loading your reviews..." />}

      {data && !error && data.total === 0 && (
        <div className="mt-6 rounded-xl border border-dashed border-line p-10 text-center">
          {active ? (
            <>
              <p className="text-muted">No reviews match your search.</p>
              <button type="button" onClick={clearFilters} className="mt-4 rounded-md bg-brand px-4 py-2 font-semibold text-on-brand hover:bg-brand-strong">
                Clear filters
              </button>
            </>
          ) : (
            <>
              <p className="text-muted">No reviews yet.</p>
              <Link to="/new" className="mt-4 inline-block rounded-md bg-brand px-4 py-2 font-semibold text-on-brand hover:bg-brand-strong">
                Start a review
              </Link>
            </>
          )}
        </div>
      )}

      {data && !error && data.total > 0 && (
        <>
          <p className="mt-6 text-sm text-muted" aria-live="polite">
            Showing {first} to {last} of {data.total} {data.total === 1 ? 'review' : 'reviews'}
            {loading && ' · updating...'}
          </p>
          <ul className={`mt-3 space-y-3 ${loading ? 'opacity-60' : ''}`}>
            {data.items.map((item) => (
              <ReviewRow key={item.id} item={item} onDelete={remove} />
            ))}
          </ul>
          <nav aria-label="Pages" className="mt-6 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => update({ page: data.page - 1 })}
              disabled={data.page <= 1}
              className="rounded-md bg-raised px-4 py-2 text-sm disabled:opacity-40"
            >
              Previous
            </button>
            <span className="text-sm text-muted">
              Page {data.page} of {data.totalPages}
            </span>
            <button
              type="button"
              onClick={() => update({ page: data.page + 1 })}
              disabled={data.page >= data.totalPages}
              className="rounded-md bg-raised px-4 py-2 text-sm disabled:opacity-40"
            >
              Next
            </button>
          </nav>
        </>
      )}
    </section>
  )
}
