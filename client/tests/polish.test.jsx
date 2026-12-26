import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const signOut = vi.fn()
vi.mock('../src/lib/supabase', () => ({ supabase: { auth: { signOut: (...a) => signOut(...a) } } }))

import Layout from '../src/components/Layout'
import NotFound from '../src/pages/NotFound'
import AuthForm from '../src/components/AuthForm'
import ReviewRow from '../src/components/ReviewRow'
import { ListSkeleton, ReportSkeleton } from '../src/components/Skeleton'
import { reviewTitle } from '../src/lib/reviewTitle'
import { useDocumentTitle } from '../src/lib/title'

afterEach(() => { cleanup(); signOut.mockReset(); document.title = '' })

describe('reviewTitle', () => {
  it('uses a real project name', () => {
    expect(reviewTitle({ project_name: '  Shop app ', file_name: 'a.js', language: 'javascript' })).toBe('Shop app')
  })
  it('falls back to the file name, then to a language snippet', () => {
    expect(reviewTitle({ project_name: 'Untitled review', file_name: 'textures.js', language: 'javascript' })).toBe('textures.js')
    expect(reviewTitle({ project_name: 'Untitled review', file_name: null, language: 'python' })).toBe('Python snippet')
    expect(reviewTitle({ project_name: '', language: 'javascript' })).toBe('JavaScript snippet')
    expect(reviewTitle({ language: 'cobol' })).toBe('Code snippet')
  })
})

describe('ReviewRow naming', () => {
  const base = { id: 'x1', language: 'javascript', score: 90, grade: 'Excellent', counts: { critical: 0, high: 0, medium: 0, low: 0 }, ai: false, docs: false, snippet: null, created_at: '2026-12-25T11:07:00Z' }
  const show = (item) => render(<MemoryRouter><ul><ReviewRow item={item} onDelete={async () => {}} /></ul></MemoryRouter>)
  it('an untitled upload is named after its file, and the file name is not repeated underneath', () => {
    show({ ...base, project_name: 'Untitled review', file_name: 'textures.js' })
    expect(screen.getByRole('link', { name: 'textures.js' })).toBeTruthy()
    expect(screen.getByText(/^javascript · /)).toBeTruthy()
  })
  it('an untitled paste is called a snippet', () => {
    show({ ...base, project_name: 'Untitled review', file_name: null, language: 'python' })
    expect(screen.getByRole('link', { name: 'Python snippet' })).toBeTruthy()
  })
  it('a named project keeps its name and shows the file underneath', () => {
    show({ ...base, project_name: 'Solar system', file_name: 'sun.js' })
    expect(screen.getByRole('link', { name: 'Solar system' })).toBeTruthy()
    expect(screen.getByText(/sun\.js · javascript/)).toBeTruthy()
  })
})

describe('Layout', () => {
  const app = (start = '/') => render(
    <MemoryRouter initialEntries={[start]}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<h1>Home page</h1>} />
          <Route path="/new" element={<h1>New page</h1>} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
  it('has a skip link that is the first thing the keyboard reaches, plus landmarks', async () => {
    const user = userEvent.setup(); app()
    await user.tab()
    const skip = screen.getByRole('link', { name: 'Skip to content' })
    expect(document.activeElement).toBe(skip); expect(skip.getAttribute('href')).toBe('#main')
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeTruthy()
    expect(screen.getByRole('main').id).toBe('main')
  })
  it('moves focus to the page when you go to another page, but not on first load', async () => {
    const user = userEvent.setup(); app()
    expect(document.activeElement).not.toBe(screen.getByRole('main'))
    await user.click(screen.getByRole('link', { name: 'New review' }))
    expect(await screen.findByText('New page')).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('main')))
  })
  it('Log out signs out', async () => {
    const user = userEvent.setup(); app()
    await user.click(screen.getByRole('button', { name: 'Log out' }))
    expect(signOut).toHaveBeenCalledTimes(1)
  })
  it('an unknown address shows the not found page, with a way home, and a tab title', async () => {
    app('/nothing/here')
    expect(screen.getByRole('heading', { name: 'Page not found', level: 1 })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Back to the dashboard' }).getAttribute('href')).toBe('/')
    expect(document.title).toBe('Page not found · AI Code Review')
  })
})

describe('AuthForm', () => {
  it('sets the tab title, passes autocomplete hints and announces errors', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter><AuthForm title="Log in" button="Log in" onSubmit={async () => { throw new Error('Invalid login credentials') }}
      fields={[{ name: 'email', label: 'Email', type: 'email', autoComplete: 'email' }, { name: 'password', label: 'Password', type: 'password', autoComplete: 'current-password' }]} /></MemoryRouter>)
    expect(document.title).toBe('Log in · AI Code Review')
    expect(screen.getByLabelText('Password').getAttribute('autocomplete')).toBe('current-password')
    await user.type(screen.getByLabelText('Email'), 'a@b.co'); await user.type(screen.getByLabelText('Password'), 'password1')
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Invalid login credentials')
  })
})

describe('loading placeholders', () => {
  it('tell screen readers what is loading and hide the grey blocks', () => {
    render(<><ListSkeleton label="Loading your reviews..." /><ReportSkeleton /></>)
    expect(screen.getAllByRole('status').map((n) => n.textContent)).toEqual(['Loading your reviews...', 'Loading review...'])
  })
})

describe('useDocumentTitle', () => {
  it('sets and updates the tab title', () => {
    function T({ name }) { useDocumentTitle(name); return null }
    const { rerender } = render(<T name="Profile" />)
    expect(document.title).toBe('Profile · AI Code Review')
    rerender(<T name="Dashboard" />); expect(document.title).toBe('Dashboard · AI Code Review')
    rerender(<T name="" />); expect(document.title).toBe('AI Code Review')
  })
})
