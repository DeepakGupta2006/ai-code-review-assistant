// The AI review box: summary, strengths and suggestions, plus the button to run it.
export default function AiPanel({ ai, running, error, onRun, disabled = false }) {
  const button = (label) => (
    <button
      type="button"
      onClick={onRun}
      disabled={disabled}
      className="rounded-md bg-brand px-4 py-2 text-sm font-semibold text-on-brand hover:bg-brand-strong disabled:opacity-50"
    >
      {label}
    </button>
  )

  return (
    <section aria-label="AI review" className="mb-6 rounded-md border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">AI review</h2>
        {ai?.status === 'done' && !running && (
          <button type="button" onClick={onRun} disabled={disabled} className="text-sm text-muted underline hover:text-ink disabled:opacity-50">
            Run again
          </button>
        )}
      </div>

      {running && (
        <p role="status" className="mt-3 animate-pulse text-sm text-muted">
          Reviewing your code with Gemini. This usually takes 10 to 30 seconds...
        </p>
      )}

      {!running && error && (
        <p role="alert" className="mt-3 text-sm text-accent">
          {error}
        </p>
      )}

      {!running && !ai && (
        <div className="mt-3">
          <p className="mb-3 text-sm text-muted">
            Get a plain-language review of quality, readability and best practices. Your code is sent to Google Gemini
            when you run it.
          </p>
          {button('Run AI review')}
        </div>
      )}

      {!running && ai?.status === 'failed' && (
        <div className="mt-3">
          {!error && <p className="mb-3 text-sm text-accent">{ai.error || 'The last AI review did not finish.'}</p>}
          {button('Try again')}
        </div>
      )}

      {ai?.status === 'done' && (
        <div className="mt-3 space-y-4">
          <p>{ai.summary}</p>
          {ai.strengths?.length > 0 && (
            <div>
              <h3 className="mb-1 text-sm font-semibold uppercase tracking-wide text-muted">Done well</h3>
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {ai.strengths.map((s, i) => (
                  <li key={`${i}-${s}`}>{s}</li>
                ))}
              </ul>
            </div>
          )}
          {ai.improvements?.length > 0 && (
            <div>
              <h3 className="mb-1 text-sm font-semibold uppercase tracking-wide text-muted">Suggestions</h3>
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {ai.improvements.map((s, i) => (
                  <li key={`${i}-${s}`}>{s}</li>
                ))}
              </ul>
            </div>
          )}
          <p className="text-xs text-muted">
            AI can make mistakes. Check suggestions before using them.
            {ai.model && ` Model: ${ai.model}.`}
          </p>
        </div>
      )}
    </section>
  )
}
