import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

const signInWithOAuth = vi.fn()
const shared = vi.hoisted(() => ({ loginError: '' }))
vi.mock('../src/lib/supabase', () => ({ get loginError() { return shared.loginError }, supabase: { auth: { signInWithOAuth: (...a) => signInWithOAuth(...a), signOut: vi.fn(), signInWithPassword: vi.fn(), signUp: vi.fn() } } }))

import Insights, { ScoreTrend, SeverityBars } from '../src/components/Charts'
import ThemeToggle from '../src/components/ThemeToggle'
import GitHubButton from '../src/components/GitHubButton'
import Login from '../src/pages/Login'
import Signup from '../src/pages/Signup'
import { initTheme, getTheme } from '../src/lib/theme'
import { monacoTheme } from '../src/lib/monaco'

afterEach(cleanup)
beforeEach(() => {
  signInWithOAuth.mockReset()
  localStorage.clear()
  delete document.documentElement.dataset.theme
})

const trend = [
  { date: '2026-12-20T10:00:00Z', score: 60 },
  { date: '2026-12-22T10:00:00Z', score: 75 },
  { date: '2026-12-25T10:00:00Z', score: 88 },
]

describe('dashboard charts', () => {
  it('score trend: one focusable point per review, latest score in the label, and a text table', async () => {
    render(<ScoreTrend trend={trend} />)
    expect(screen.getByRole('img', { name: /last 3 review scores.*latest score is 88/i })).toBeTruthy()
    expect(screen.getAllByLabelText(/score \d+/i)).toHaveLength(3)
    expect(screen.getByRole('table', { name: /score of each review/i })).toBeTruthy()
    await userEvent.setup().hover(screen.getByLabelText(/score 60/i))
    expect(screen.getAllByText(/score/i).length).toBeGreaterThan(0)
  })

  it('a single review still draws', () => {
    render(<ScoreTrend trend={[trend[0]]} />)
    expect(screen.getAllByLabelText(/score 60/i)).toHaveLength(1)
  })

  it('severity bars show every level with its count', () => {
    render(<SeverityBars severity={{ critical: 0, high: 3, medium: 5, low: 12 }} />)
    expect(screen.getByText('20 findings in your latest reviews')).toBeTruthy()
    for (const label of ['Critical', 'High', 'Medium', 'Low']) expect(screen.getByText(label)).toBeTruthy()
    expect(screen.getByText('12')).toBeTruthy()
  })

  it('Insights shows nothing for old or empty stats', () => {
    const { container, rerender } = render(<Insights stats={{ total: 1, average_score: 80, ai_reviewed: 0 }} />)
    expect(container.innerHTML).toBe('')
    rerender(<Insights stats={{ trend: [], severity: { critical: 0, high: 0, medium: 0, low: 0 } }} />)
    expect(container.innerHTML).toBe('')
    rerender(<Insights stats={{ trend, severity: { critical: 0, high: 1, medium: 0, low: 0 } }} />)
    expect(screen.getByRole('region', { name: 'Charts' })).toBeTruthy()
  })
})

describe('theme', () => {
  it('starts dark, switches to light, remembers it, and switches back', async () => {
    initTheme()
    expect(getTheme()).toBe('dark')
    const user = userEvent.setup()
    render(<ThemeToggle />)
    await user.click(screen.getByRole('button', { name: 'Light theme' }))
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(localStorage.getItem('theme')).toBe('light')
    await user.click(screen.getByRole('button', { name: 'Dark theme' }))
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('a saved light choice is applied on load; the editor theme follows', () => {
    localStorage.setItem('theme', 'light')
    initTheme()
    expect(getTheme()).toBe('light')
    expect(monacoTheme('light')).toBe('paper')
    expect(monacoTheme('dark')).toBe('midnight')
  })
})

describe('GitHub login', () => {
  it('asks Supabase for GitHub and comes back to this site', async () => {
    signInWithOAuth.mockResolvedValue({ error: null })
    await userEvent.setup().click((render(<GitHubButton />), screen.getByRole('button', { name: /continue with github/i })))
    expect(signInWithOAuth).toHaveBeenCalledWith({ provider: 'github', options: { redirectTo: window.location.origin } })
  })

  it('shows the error when GitHub login is not set up', async () => {
    signInWithOAuth.mockResolvedValue({ error: { message: 'Unsupported provider: provider is not enabled' } })
    render(<GitHubButton />)
    await userEvent.setup().click(screen.getByRole('button', { name: /continue with github/i }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/not enabled/)
    expect(screen.getByRole('button', { name: /continue with github/i }).disabled).toBe(false)
  })

  it('is on the login and signup pages', () => {
    for (const Page of [Login, Signup]) {
      render(<MemoryRouter><Page /></MemoryRouter>)
      expect(screen.getByRole('button', { name: /continue with github/i })).toBeTruthy()
      cleanup()
    }
  })
})

describe('sign-in errors', () => {
  it('shows nothing when there is no error', () => {
    shared.loginError = ''
    render(<MemoryRouter><Login /></MemoryRouter>)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows the error that GitHub or Supabase sent back, on login and signup', () => {
    shared.loginError = 'Error getting user email from external provider'
    for (const Page of [Login, Signup]) {
      render(<MemoryRouter><Page /></MemoryRouter>)
      expect(screen.getByRole('alert').textContent).toMatch(/getting user email/)
      cleanup()
    }
    shared.loginError = ''
  })
})

describe('languages', () => {
  it('lists every language once, with file endings, a sample and a filter entry', async () => {
    const { LANGUAGES, ALLOWED_EXTENSIONS, languageLabel } = await import('../src/lib/languages')
    const { samples } = await import('../src/lib/samples')
    const { LANGUAGE_OPTIONS } = await import('../src/lib/history')
    expect(LANGUAGES.map((l) => l.id)).toEqual(['javascript', 'typescript', 'python', 'java', 'c', 'cpp', 'csharp', 'go', 'php', 'rust'])
    for (const l of LANGUAGES) {
      expect(samples[l.id], `sample for ${l.id}`).toBeTruthy()
      expect(LANGUAGE_OPTIONS.some(([id]) => id === l.id)).toBe(true)
    }
    expect(new Set(ALLOWED_EXTENSIONS).size).toBe(ALLOWED_EXTENSIONS.length) // no ending belongs to two languages
    expect(languageLabel('cpp')).toBe('C++')
    expect(languageLabel('csharp')).toBe('C#')
    expect(languageLabel('unknown')).toBe('unknown')
  })

  it('the upload box accepts the new file endings and rejects others', async () => {
    const { default: FileUpload } = await import('../src/components/FileUpload')
    const setFiles = vi.fn()
    const setMessage = vi.fn()
    const { container } = render(<FileUpload files={[]} setFiles={setFiles} setMessage={setMessage} />)
    const input = container.querySelector('input[type=file]')
    expect(input.getAttribute('accept')).toContain('.java')
    expect(input.getAttribute('accept')).toContain('.rs')
    const make = (name) => new File(['x = 1'], name, { type: 'text/plain' })
    await userEvent.setup({ applyAccept: false }).upload(input, [make('Main.java'), make('a.rs'), make('notes.txt')])
    expect(setFiles.mock.calls.at(-1)[0].map((f) => f.name)).toEqual(['Main.java', 'a.rs'])
    expect(setMessage.mock.calls.at(-1)[0]).toMatch(/notes\.txt.*not allowed/)
  })
})
