import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { api } from '../lib/api'

export default function Report() {
  const { id } = useParams()
  const [review, setReview] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api(`/api/reviews/${id}`).then(setReview).catch((err) => setError(err.message))
  }, [id])

  if (error) return <p className="text-accent">{error}</p>
  if (!review) return <p className="text-muted">Loading...</p>

  return (
    <section className="max-w-4xl">
      <h2 className="text-2xl font-bold">{review.project_name}</h2>
      <p className="mt-1 text-sm text-muted">
        {review.language} · saved {new Date(review.created_at).toLocaleString()}
      </p>
      <p className="mt-4 text-sm text-muted">Saved code. The analysis results will appear here from Day 6.</p>
      <pre className="mt-2 overflow-auto rounded-md border border-line bg-surface p-4 text-sm">{review.code}</pre>
    </section>
  )
}
