const STYLE = {
  critical: { badge: 'bg-danger text-on-brand', border: 'border-danger' },
  high: { badge: 'bg-danger/20 text-danger', border: 'border-danger' },
  medium: { badge: 'bg-accent/20 text-accent', border: 'border-accent' },
  low: { badge: 'bg-raised text-muted', border: 'border-line' },
  info: { badge: 'bg-raised text-muted', border: 'border-line' },
}
const ORDER = ['critical', 'high', 'medium', 'low']

export default function FindingList({ findings, info }) {
  if (!info) {
    return <p className="text-sm text-muted">This review was saved before analysis was added.</p>
  }
  if (info.error) {
    return <p className="text-sm text-accent">The analysis could not finish. Your code is saved.</p>
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold">{info.total} findings</span>
        {ORDER.filter((s) => info.bySeverity?.[s]).map((s) => (
          <span key={s} className={`rounded px-2 py-0.5 ${STYLE[s].badge}`}>
            {info.bySeverity[s]} {s}
          </span>
        ))}
        <span className="text-muted">checked with {info.ran.join(', ')}</span>
      </div>

      {info.skipped?.length > 0 && (
        <p className="text-sm text-accent">
          Skipped: {info.skipped.map((s) => `${s.tool} ${s.reason}`).join('; ')}.
        </p>
      )}
      {info.truncated && <p className="text-sm text-muted">Showing the 200 most serious findings.</p>}

      {findings.length === 0 && <p className="text-muted">No problems found by the static tools.</p>}

      <ul className="space-y-3">
        {findings.map((f) => (
          <li key={f.id} className={`rounded-md border border-l-4 bg-surface p-4 ${STYLE[f.severity].border}`}>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className={`rounded px-2 py-0.5 font-semibold uppercase ${STYLE[f.severity].badge}`}>{f.severity}</span>
              {f.line_number && <span className="text-muted">line {f.line_number}</span>}
              <span className="text-muted">
                {f.category} · {f.source} · {f.rule}
              </span>
            </div>
            <p className="mt-2 font-medium">{f.issue}</p>
            <p className="mt-1 text-sm text-muted">{f.explanation}</p>
            {f.suggested_fix && (
              <p className="mt-2 text-sm">
                <span className="text-brand">Fix: </span>
                {f.suggested_fix}
              </p>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
