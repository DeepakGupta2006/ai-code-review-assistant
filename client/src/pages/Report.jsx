import { useParams } from 'react-router-dom'

export default function Report() {
  const { id } = useParams()
  return (
    <section>
      <h2 className="text-2xl font-bold">Review report</h2>
      <p className="mt-2 text-slate-400">Report {id} will be shown here from Day 7.</p>
    </section>
  )
}
