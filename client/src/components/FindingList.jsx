import { CATEGORY_LABELS, SEVERITIES, countBy, groupFindings, isAi } from '../lib/findings'

const STYLE = {
  critical: { badge: 'bg-danger text-on-brand', border: 'border-danger' },
  high: { badge: 'bg-danger/20 text-danger', border: 'border-danger' },
  medium: { badge: 'bg-accent/20 text-accent', border: 'border-accent' },
  low: { badge: 'bg-raised text-muted', border: 'border-line' },
  info: { badge: 'bg-raised text-muted', border: 'border-line' },
}

const chip = (active) =>
  `rounded-md px-3 py-1 text-sm ${active ? 'bg-brand text-on-brand' : 'bg-raised text-muted hover:text-ink'}`

export default function FindingList({ all, visible, filters, setFilters, selectedId, onSelect }) {
  const bySeverity = countBy(all, 'severity')
  const byCategory = countBy(all, 'category')
  const groups = groupFindings(visible, filters.group)
  const set = (patch) => setFilters({ ...filters, ...patch })
  const filtered = filters.severity !== 'all' || filters.category !== 'all' || filters.source !== 'all'
  const aiCount = all.filter(isAi).length

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => set({ severity: 'all' })} className={chip(filters.severity === 'all')}>
          All {all.length}
        </button>
        {SEVERITIES.filter((s) => bySeverity[s]).map((s) => (
          <button key={s} type="button" onClick={() => set({ severity: s })} className={chip(filters.severity === s)}>
            {s} {bySeverity[s]}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-4 text-sm text-muted">
        <label>
          Category{' '}
          <select
            value={filters.category}
            onChange={(e) => set({ category: e.target.value })}
            className="rounded-md bg-raised p-1 text-ink"
          >
            <option value="all">All</option>
            {Object.keys(byCategory).map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c] || c} ({byCategory[c]})
              </option>
            ))}
          </select>
        </label>
        <span>
          Group by{' '}
          <button type="button" onClick={() => set({ group: 'severity' })} className={chip(filters.group === 'severity')}>
            Severity
          </button>{' '}
          <button type="button" onClick={() => set({ group: 'category' })} className={chip(filters.group === 'category')}>
            Category
          </button>
        </span>
        {aiCount > 0 && aiCount < all.length && (
          <span>
            Source{' '}
            <button type="button" onClick={() => set({ source: 'all' })} className={chip(filters.source === 'all')}>
              All
            </button>{' '}
            <button type="button" onClick={() => set({ source: 'static' })} className={chip(filters.source === 'static')}>
              Static {all.length - aiCount}
            </button>{' '}
            <button type="button" onClick={() => set({ source: 'ai' })} className={chip(filters.source === 'ai')}>
              AI {aiCount}
            </button>
          </span>
        )}
      </div>

      {visible.length === 0 && filtered && (
        <p className="text-sm text-muted">
          No findings match these filters.{' '}
          <button type="button" onClick={() => set({ severity: 'all', category: 'all', source: 'all' })} className="text-brand underline">
            Clear filters
          </button>
        </p>
      )}

      {groups.map((g) => (
        <section key={g.key}>
          <h4 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
            {g.label} ({g.items.length})
          </h4>
          <ul className="space-y-3">
            {g.items.map((f) => {
              const style = STYLE[f.severity] || STYLE.low
              return (
                <li key={f.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(f.id === selectedId ? null : f.id)}
                    aria-pressed={f.id === selectedId}
                    className={`w-full rounded-md border border-l-4 bg-surface p-4 text-left ${style.border} ${
                      f.id === selectedId ? 'ring-2 ring-brand' : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={`rounded px-2 py-0.5 font-semibold uppercase ${style.badge}`}>{f.severity}</span>
                      {f.line_number && <span className="text-muted">line {f.line_number}</span>}
                      {isAi(f) && <span className="rounded bg-brand/20 px-2 py-0.5 font-semibold text-brand">AI</span>}
                      <span className="text-muted">
                        {[CATEGORY_LABELS[f.category] || f.category, isAi(f) ? null : f.source, f.rule].filter(Boolean).join(' · ')}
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
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
