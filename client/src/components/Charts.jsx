import { useState } from 'react'

// Two small charts for the dashboard, drawn with plain SVG and HTML (no chart library).
// Each chart has a text version (a table or numbers) so it works with a screen reader too.

const W = 600
const H = 190
const PAD = { left: 34, right: 16, top: 14, bottom: 26 }

const day = (iso) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

export function ScoreTrend({ trend }) {
  const [active, setActive] = useState(null)
  const n = trend.length
  const x = (i) => PAD.left + (n === 1 ? 0.5 : i / (n - 1)) * (W - PAD.left - PAD.right)
  const y = (score) => PAD.top + (1 - score / 100) * (H - PAD.top - PAD.bottom)
  const points = trend.map((p, i) => [x(i), y(p.score)])
  const shown = active === null ? n - 1 : active
  const tip = trend[shown]

  return (
    <figure className="relative rounded-md border border-line bg-surface p-3 sm:p-4">
      <figcaption className="text-sm font-semibold">Score over time</figcaption>
      <p className="text-xs text-muted">Your last {n} scored reviews, oldest to newest</p>
      <div className="relative mt-2">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Line chart of your last ${n} review scores. The latest score is ${trend[n - 1].score}.`}>
          {[0, 50, 100].map((v) => (
            <g key={v}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke="var(--color-line)" strokeWidth="1" />
              <text x={PAD.left - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--color-muted)">
                {v}
              </text>
            </g>
          ))}
          <polyline points={points.map((p) => p.join(',')).join(' ')} fill="none" stroke="var(--color-brand)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          {points.map(([px, py], i) => (
            <g key={i}>
              <circle cx={px} cy={py} r={i === shown ? 6 : 4} fill="var(--color-brand)" stroke="var(--color-surface)" strokeWidth="2" />
              {/* a bigger invisible target, so the point is easy to hover or tap */}
              <circle
                cx={px}
                cy={py}
                r="14"
                fill="transparent"
                tabIndex={0}
                aria-label={`${day(trend[i].date)}: score ${trend[i].score}`}
                onMouseEnter={() => setActive(i)}
                onMouseLeave={() => setActive(null)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                onClick={() => setActive(i)}
              />
            </g>
          ))}
          <text x={PAD.left} y={H - 6} fontSize="11" fill="var(--color-muted)">
            {day(trend[0].date)}
          </text>
          {n > 1 && (
            <text x={W - PAD.right} y={H - 6} textAnchor="end" fontSize="11" fill="var(--color-muted)">
              {day(trend[n - 1].date)}
            </text>
          )}
        </svg>
        <p className="pointer-events-none absolute right-3 top-3 rounded-md bg-raised px-2 py-1 text-xs" aria-hidden="true">
          {day(tip.date)} · score <strong>{tip.score}</strong>
        </p>
      </div>
      <table className="sr-only">
        <caption>Score of each review</caption>
        <thead>
          <tr>
            <th>Date</th>
            <th>Score</th>
          </tr>
        </thead>
        <tbody>
          {trend.map((p, i) => (
            <tr key={i}>
              <td>{day(p.date)}</td>
              <td>{p.score}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}

const SEVERITIES = [
  ['critical', 'Critical', 'var(--color-danger)'],
  ['high', 'High', 'var(--color-danger)'],
  ['medium', 'Medium', 'var(--color-accent)'],
  ['low', 'Low', 'var(--color-muted)'],
]

export function SeverityBars({ severity }) {
  const total = SEVERITIES.reduce((sum, [key]) => sum + (severity[key] || 0), 0)
  const max = Math.max(1, ...SEVERITIES.map(([key]) => severity[key] || 0))
  return (
    <figure className="rounded-md border border-line bg-surface p-3 sm:p-4">
      <figcaption className="text-sm font-semibold">Findings by severity</figcaption>
      <p className="text-xs text-muted">{total} findings in your latest reviews</p>
      <ul className="mt-3 space-y-2">
        {SEVERITIES.map(([key, label, color]) => {
          const count = severity[key] || 0
          return (
            <li key={key} className="grid grid-cols-[4.5rem_1fr_2.5rem] items-center gap-2 text-sm">
              <span className="text-muted">{label}</span>
              <span className="block h-2.5 rounded-r-full bg-raised" aria-hidden="true">
                <span className="block h-2.5 rounded-r-full" style={{ width: `${(count / max) * 100}%`, background: color }} />
              </span>
              <span className="text-right font-semibold">{count}</span>
            </li>
          )
        })}
      </ul>
    </figure>
  )
}

export default function Insights({ stats }) {
  const trend = Array.isArray(stats.trend) ? stats.trend : []
  const severity = stats.severity || null
  const hasSeverity = severity && Object.values(severity).some((v) => v > 0)
  if (trend.length === 0 && !hasSeverity) return null
  return (
    <section aria-label="Charts" className="mt-4 grid gap-3 lg:grid-cols-2">
      {trend.length > 0 && <ScoreTrend trend={trend} />}
      {hasSeverity && <SeverityBars severity={severity} />}
    </section>
  )
}
