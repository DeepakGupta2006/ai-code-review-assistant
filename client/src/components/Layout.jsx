import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { api } from '../lib/api'
import ThemeToggle from './ThemeToggle'

const links = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/new', label: 'New review' },
  { to: '/leaderboard', label: 'Leaderboard' },
  { to: '/profile', label: 'Profile' },
]

const linkClass = ({ isActive }) =>
  `rounded-md px-3 py-2 text-sm ${isActive ? 'bg-brand text-on-brand' : 'text-muted hover:bg-raised hover:text-ink'}`

export default function Layout() {
  const { pathname } = useLocation()
  const main = useRef(null)
  const first = useRef(true)
  const [isAdmin, setIsAdmin] = useState(false)

  // The Admin link is only shown to admins (the server checks again on every admin request)
  useEffect(() => {
    let alive = true
    api('/api/profile')
      .then((p) => alive && setIsAdmin(Boolean(p.is_admin)))
      .catch(() => {})
    return () => { alive = false }
  }, [])

  // After you move to another page, put keyboard focus at the top of it (and let screen readers start there)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    main.current?.focus()
  }, [pathname])

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-base text-ink">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-brand focus:px-4 focus:py-2 focus:font-semibold focus:text-on-brand"
      >
        Skip to content
      </a>
      <aside className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-line p-3 md:w-56 md:flex-none md:flex-col md:items-stretch md:gap-2 md:border-b-0 md:border-r md:p-4">
        <p className="mr-2 font-bold md:mb-4 md:mr-0 md:text-lg">AI Code Review</p>
        <nav aria-label="Main" className="order-last flex w-full flex-wrap gap-1 md:order-none md:w-auto md:flex-1 md:flex-col md:gap-2">
          {[...links, ...(isAdmin ? [{ to: '/admin', label: 'Admin' }] : [])].map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={linkClass}>
              {l.label}
            </NavLink>
          ))}
          <ThemeToggle className="rounded-md px-3 py-2 text-left text-sm text-muted hover:bg-raised hover:text-ink" />
        </nav>
        <button
          type="button"
          onClick={() => supabase.auth.signOut()}
          className="ml-auto rounded-md px-3 py-2 text-sm text-muted hover:bg-raised hover:text-ink md:ml-0 md:text-left"
        >
          Log out
        </button>
      </aside>
      <main id="main" ref={main} tabIndex={-1} className="min-w-0 flex-1 p-4 outline-none sm:p-6">
        <Outlet />
      </main>
    </div>
  )
}
