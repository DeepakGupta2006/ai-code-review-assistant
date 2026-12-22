import { NavLink, Outlet } from 'react-router-dom'
import { supabase } from '../lib/supabase'

const links = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/new', label: 'New review' },
  { to: '/profile', label: 'Profile' },
]

const linkClass = ({ isActive }) =>
  `rounded-md px-3 py-2 text-sm ${isActive ? 'bg-brand text-on-brand' : 'text-muted hover:bg-raised'}`

export default function Layout() {
  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-base text-ink">
      <aside className="flex md:flex-col gap-2 border-b md:border-b-0 md:border-r border-line p-4 md:w-56">
        <h1 className="hidden md:block mb-4 text-lg font-bold">AI Code Review</h1>
        <nav className="flex md:flex-col gap-2 flex-1">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={linkClass}>
              {l.label}
            </NavLink>
          ))}
        </nav>
        <button
          onClick={() => supabase.auth.signOut()}
          className="rounded-md px-3 py-2 text-sm text-left text-muted hover:bg-raised"
        >
          Log out
        </button>
      </aside>
      <main className="flex-1 p-6">
        <Outlet />
      </main>
    </div>
  )
}
