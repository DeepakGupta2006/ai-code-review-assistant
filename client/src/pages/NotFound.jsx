import { Link } from 'react-router-dom'
import { useDocumentTitle } from '../lib/title'

export default function NotFound() {
  useDocumentTitle('Page not found')
  return (
    <section className="max-w-xl">
      <h1 className="text-2xl font-bold">Page not found</h1>
      <p className="mt-2 text-muted">This page does not exist. The link may be old or mistyped.</p>
      <Link to="/" className="mt-6 inline-block rounded-md bg-brand px-4 py-2 font-semibold text-on-brand hover:bg-brand-strong">
        Back to the dashboard
      </Link>
    </section>
  )
}
