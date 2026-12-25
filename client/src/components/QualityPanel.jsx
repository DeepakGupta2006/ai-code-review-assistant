// Quality overview: score, code metrics, and the most complex functions.
const LIMIT = 10 // complexity above this is flagged as a code smell

const levelOf = (c) => (c > 20 ? 'very high' : c > LIMIT ? 'high' : 'ok')
const BAR = { ok: 'bg-brand', high: 'bg-accent', 'very high': 'bg-danger' }
const SCORE_BAR = { Excellent: 'bg-brand', Good: 'bg-brand', 'Needs work': 'bg-accent', Poor: 'bg-danger' }

function Stat({ label, value, hint }) {
  return (
    <div className="rounded-md bg-raised p-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 text-xl font-semibold">{value}</dd>
      {hint && <dd className="text-xs text-muted">{hint}</dd>}
    </div>
  )
}

function Score({ score }) {
  if (!score) {
    return (
      <div>
        <h3 className="text-lg font-semibold">Quality score</h3>
        <p className="mt-3 text-sm text-muted">No score, because the analysis did not finish.</p>
      </div>
    )
  }
  return (
    <div>
      <h3 className="text-lg font-semibold">Quality score</h3>
      <p className="mt-2 flex items-baseline gap-2">
        <span className="text-5xl font-bold" aria-label={`Score ${score.value} out of 100`}>
          {score.value}
        </span>
        <span className="text-muted">/ 100</span>
        <span className="ml-2 rounded bg-raised px-2 py-0.5 text-sm font-semibold">{score.grade}</span>
      </p>
      <div className="mt-3 h-2 rounded bg-raised" role="presentation">
        <div className={`h-2 rounded ${SCORE_BAR[score.grade] || 'bg-brand'}`} style={{ width: `${score.value}%` }} />
      </div>
      <details className="mt-3 text-sm text-muted">
        <summary className="cursor-pointer hover:text-ink">How is this calculated?</summary>
        <p className="mt-2">
          The score starts at 100. Every finding (static tools, code smells and AI) takes points off, and each severity
          has a limit so small problems cannot hide big ones.
        </p>
        <ul className="mt-2 space-y-1">
          {score.breakdown.map((b) => (
            <li key={b.severity} className="flex justify-between">
              <span>
                {b.severity} × {b.count}
              </span>
              <span>-{b.points}</span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  )
}

function Chart({ top }) {
  const scale = Math.max(12, ...top.map((f) => f.complexity))
  return (
    <div>
      <h3 className="text-lg font-semibold">Most complex functions</h3>
      {top.length === 0 ? (
        <p className="mt-3 text-sm text-muted">No functions found in this file.</p>
      ) : (
        <>
          <ol className="mt-3 space-y-2">
            {top.map((f) => {
              const level = levelOf(f.complexity)
              return (
                <li key={`${f.name}-${f.line}`} title={`${f.name}, line ${f.line}: complexity ${f.complexity}, ${f.length} lines`}>
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="truncate">
                      {f.name} <span className="text-muted">line {f.line}</span>
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {f.complexity}
                      {level !== 'ok' && <span className="text-muted"> · {level}</span>}
                    </span>
                  </div>
                  <div className="relative mt-1 h-2 rounded bg-raised">
                    <div
                      className={`h-2 rounded-r ${BAR[level]}`}
                      style={{ width: `${(f.complexity / scale) * 100}%`, minWidth: 4 }}
                    />
                    <div className="absolute inset-y-[-2px] w-px bg-muted/60" style={{ left: `${(LIMIT / scale) * 100}%` }} />
                  </div>
                </li>
              )
            })}
          </ol>
          <p className="mt-2 text-xs text-muted">Complexity counts the paths through a function. The line marks the limit of {LIMIT}.</p>
        </>
      )}
    </div>
  )
}

export default function QualityPanel({ complexity, score, smellCount, onShowSmells }) {
  let middle
  if (!complexity) {
    middle = <p className="text-sm text-muted">This review was saved before code metrics were added. Create a new review to see them.</p>
  } else if (complexity.error) {
    middle = (
      <p className="text-sm text-accent">
        {complexity.reason === 'missing'
          ? 'Python is not installed on the server, so the code metrics were skipped.'
          : 'The code could not be measured, because it has a syntax error. Fix it and review again.'}
      </p>
    )
  }

  return (
    <section aria-label="Quality overview" className="mt-6 grid gap-6 rounded-md border border-line bg-surface p-4 lg:grid-cols-3">
      <Score score={score} />

      <div>
        <h3 className="text-lg font-semibold">Code metrics</h3>
        {middle || (
          <>
            <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              <Stat label="Lines of code" value={complexity.loc.code} hint={`${complexity.loc.total} total`} />
              <Stat label="Functions" value={complexity.functions} />
              <Stat label="Classes" value={complexity.classes} />
              <Stat label="Average complexity" value={complexity.avgComplexity} />
              <Stat label="Highest complexity" value={complexity.maxComplexity} />
              <Stat label="File complexity" value={complexity.fileComplexity} />
            </dl>
            <p className="mt-3 text-sm text-muted">
              Code smells: <span className="font-semibold text-ink">{smellCount}</span>
              {smellCount > 0 && (
                <>
                  {' · '}
                  <button type="button" onClick={onShowSmells} className="text-brand underline">
                    Show them
                  </button>
                </>
              )}
            </p>
          </>
        )}
      </div>

      {complexity && !complexity.error ? <Chart top={complexity.topFunctions || []} /> : <div />}
    </section>
  )
}
