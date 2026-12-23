import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import FindingList from '../components/FindingList'

export default function Report() {
  const { id } = useParams()
  const [review, setReview] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api(`/api/reviews/${id}`).then(setReview).catch((err) => setError(err.message))
  }, [id])

  if (error) return <p className="text-accent">{error}</p>
  if (!review || review.id !== id) return <p className="text-muted">Loading...</p>

  return (
    <section className="max-w-4xl">
      <h2 className="text-2xl font-bold">{review.project_name}</h2>
      <p className="mt-1 text-sm text-muted">
        {review.file_name ? `${review.file_name} · ` : ''}
        {review.language} · saved {new Date(review.created_at).toLocaleString()}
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

      <h3 className="mt-6 text-lg font-semibold">Static analysis</h3>
      <div className="mt-3">
        <FindingList findings={review.findings} info={review.static} />
      </div>

      <h3 className="mt-8 text-lg font-semibold">Code</h3>
      <pre className="mt-2 overflow-auto rounded-md border border-line bg-surface p-4 text-sm">{review.code}</pre>
    </section>
  )
}
