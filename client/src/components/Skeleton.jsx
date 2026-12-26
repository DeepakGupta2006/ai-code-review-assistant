// Grey pulsing blocks shown while a page loads. The hidden text is for screen readers.
export function Block({ className = '' }) {
  return <div className={`animate-pulse rounded bg-raised ${className}`} />
}

export function ListSkeleton({ rows = 3, label = 'Loading...' }) {
  return (
    <div role="status" className="mt-6 space-y-3">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="rounded-md border border-line bg-surface p-4" aria-hidden="true">
          <Block className="h-5 w-1/3" />
          <Block className="mt-3 h-4 w-1/2" />
          <Block className="mt-4 h-4 w-2/3" />
        </div>
      ))}
    </div>
  )
}

export function ReportSkeleton({ label = 'Loading review...' }) {
  return (
    <div role="status" className="space-y-6">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="space-y-6">
        <Block className="h-8 w-1/3" />
        <Block className="h-40 w-full" />
        <div className="grid gap-6 lg:grid-cols-2">
          <Block className="h-72 w-full" />
          <Block className="h-72 w-full" />
        </div>
      </div>
    </div>
  )
}
