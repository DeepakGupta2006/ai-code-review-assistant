import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { useDocumentTitle } from '../lib/title'
import { languageLabel } from '../lib/languages'

const SEVERITY_COLOR = { critical: 'bg-red-400', high: 'bg-orange-400', medium: 'bg-yellow-300', low: 'bg-sky-300' }

function Tile({ label, value }) {
  return (
    <div className="rounded-md bg-raised p-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
    </div>
  )
}

// A list of labelled bars. The number is always written next to the bar, so colour is never the only clue.
function BarList({ title, rows, color = 'bg-brand' }) {
  const max = Math.max(1, ...rows.map((r) => r.count))
  return (
    <section aria-label={title} className="rounded-md border border-line bg-surface p-4">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">No data yet.</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.label} className="grid grid-cols-[6rem_1fr_3rem] items-center gap-2 text-sm">
              <span className="truncate">{r.label}</span>
              <span className="h-2 rounded bg-raised">
                <span className={`block h-2 rounded ${r.color || color}`} style={{ width: `${(r.count / max) * 100}%` }} />
              </span>
              <span className="text-right tabular-nums">{r.count}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

const day = (iso) => (iso ? new Date(iso).toLocaleDateString() : '-')

export default function Admin() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  useDocumentTitle('Admin')

  useEffect(() => {
    api('/api/admin/overview')
      .then(setData)
      .catch((err) => setError(err.message))
  }, [])

  if (error) return <p role="alert" className="text-accent">{error}</p>
  if (!data) return <p className="text-muted">Loading...</p>
  const t = data.totals

  return (
    <section>
      <h1 className="text-2xl font-bold">Admin</h1>
      <p className="mt-1 text-sm text-muted">Usage numbers for the whole app. Code is never shown here.</p>

      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Users" value={t.users} />
        <Tile label="Active in 7 days" value={t.activeUsers7d} />
        <Tile label="Reviews" value={t.reviews} />
        <Tile label="Average score" value={t.averageScore ?? '-'} />
        <Tile label="AI reviews" value={t.aiReviews} />
        <Tile label="Documentation" value={t.docs} />
        <Tile label="Findings" value={t.findings} />
        <Tile label="Admins" value={t.admins} />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <BarList title="Reviews by language" rows={data.byLanguage.map((l) => ({ label: languageLabel(l.language), count: l.count }))} />
        <BarList title="Findings by severity" rows={data.bySeverity.map((s) => ({ label: s.severity, count: s.count, color: SEVERITY_COLOR[s.severity] }))} />
        <BarList title="Reviews per day (last 14 days)" rows={data.perDay.map((d) => ({ label: d.date.slice(5), count: d.count }))} />
      </div>

      <h2 className="mb-2 mt-8 text-lg font-semibold">Users</h2>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <caption className="sr-only">All users</caption>
          <thead className="text-xs uppercase tracking-wide text-muted">
            <tr>
              <th scope="col" className="py-2 pr-3">Name</th>
              <th scope="col" className="py-2 pr-3">Email</th>
              <th scope="col" className="py-2 pr-3 text-right">Reviews</th>
              <th scope="col" className="py-2 pr-3">Joined</th>
              <th scope="col" className="py-2 pr-3">Last review</th>
              <th scope="col" className="py-2">Flags</th>
            </tr>
          </thead>
          <tbody>
            {data.users.map((u) => (
              <tr key={u.id} className="border-t border-line">
                <td className="py-2 pr-3">{u.name}</td>
                <td className="py-2 pr-3 text-muted">{u.email}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{u.reviews}</td>
                <td className="py-2 pr-3">{day(u.joined)}</td>
                <td className="py-2 pr-3">{day(u.lastReview)}</td>
                <td className="py-2 text-xs text-muted">{[u.isAdmin && 'admin', u.onLeaderboard && 'leaderboard'].filter(Boolean).join(', ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
