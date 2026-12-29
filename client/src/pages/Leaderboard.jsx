import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { useDocumentTitle } from '../lib/title'

const TABS = [
  { id: 'average', label: 'Best average' },
  { id: 'improved', label: 'Most improved' },
]

export default function Leaderboard() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('average')
  useDocumentTitle('Leaderboard')

  useEffect(() => {
    api('/api/leaderboard')
      .then(setData)
      .catch((err) => setError(err.message))
  }, [])

  if (error) return <p role="alert" className="text-accent">{error}</p>
  if (!data) return <p className="text-muted">Loading...</p>

  const rows = data[tab]
  const rule =
    tab === 'average'
      ? `Needs at least ${data.minForAverage} reviews. Ranked by average quality score.`
      : `Needs at least ${data.minForImproved} reviews. Compares your first 3 scores with your latest 3.`

  return (
    <section>
      <h1 className="text-2xl font-bold">Leaderboard</h1>
      <p className="mt-1 text-sm text-muted">
        Only people who switched it on in their <Link to="/profile" className="underline">profile</Link> appear here ({data.players} so far).
      </p>

      <div role="tablist" aria-label="Ranking" className="mt-4 flex gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`rounded-md px-3 py-2 text-sm ${tab === t.id ? 'bg-brand text-on-brand' : 'bg-raised text-muted hover:text-ink'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted">{rule}</p>

      {rows.length === 0 ? (
        <p className="mt-6 text-muted">Nobody is here yet. Run more reviews and turn on "Show me on the leaderboard" in your profile.</p>
      ) : (
        <table className="mt-4 w-full max-w-2xl text-left text-sm">
          <caption className="sr-only">{TABS.find((t) => t.id === tab).label}</caption>
          <thead className="text-xs uppercase tracking-wide text-muted">
            <tr>
              <th scope="col" className="py-2 pr-3">#</th>
              <th scope="col" className="py-2 pr-3">Name</th>
              <th scope="col" className="py-2 pr-3 text-right">{tab === 'average' ? 'Average' : 'Improved by'}</th>
              <th scope="col" className="py-2 text-right">Reviews</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.rank} className={`border-t border-line ${r.you ? 'bg-raised font-semibold' : ''}`}>
                <td className="py-2 pr-3">{r.rank}</td>
                <td className="py-2 pr-3">
                  {r.name}
                  {r.you && <span className="ml-2 text-xs text-brand">you</span>}
                </td>
                <td className="py-2 pr-3 text-right">{tab === 'average' ? r.average : `+${r.improvement}`}</td>
                <td className="py-2 text-right">{r.reviews}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
