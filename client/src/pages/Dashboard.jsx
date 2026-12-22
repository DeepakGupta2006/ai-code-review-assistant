import { Link } from 'react-router-dom'

export default function Dashboard() {
  return (
    <section>
      <h2 className="text-2xl font-bold">Dashboard</h2>
      <p className="mt-2 text-slate-400">Your past reviews will appear here.</p>
      <div className="mt-6 rounded-xl border border-dashed border-slate-700 p-10 text-center">
        <p className="text-slate-400">No reviews yet.</p>
        <Link to="/new" className="mt-4 inline-block rounded-md bg-indigo-600 px-4 py-2">
          Start a review
        </Link>
      </div>
    </section>
  )
}
