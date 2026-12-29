import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, within, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { filtersFromParams, paramsFromFilters, apiQuery, hasActiveFilters } from '../src/lib/history'

vi.mock('../src/lib/api', () => ({ api: vi.fn() }))
import { api } from '../src/lib/api'
import Dashboard from '../src/pages/Dashboard'

afterEach(cleanup)

const item = (n, o = {}) => ({
  id: `id-${n}`, project_name: `Project ${n}`, file_name: `file${n}.js`, language: 'javascript', score: 82, grade: 'Good',
  counts: { critical: 0, high: 1, medium: 2, low: 0 }, total_findings: 3, ai: false, docs: false, snippet: null,
  created_at: '2026-12-25T11:07:00Z', ...o,
})
const page = (items, o = {}) => ({ items, total: items.length, page: 1, pageSize: 10, totalPages: 1, ...o })

function Where() { const l = useLocation(); return <p data-testid="where">{l.pathname}{l.search}</p> }
function setup(url = '/') {
  const view = render(
    <MemoryRouter initialEntries={[url]}>
      <Where />
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/new" element={<p>New review page</p>} />
        <Route path="/reviews/:id" element={<p>Report page</p>} />
      </Routes>
    </MemoryRouter>,
  )
  return { user: userEvent.setup(), view }
}
const where = () => screen.getByTestId('where').textContent
const listCalls = () => api.mock.calls.map((c) => c[0]).filter((p) => p.startsWith('/api/reviews?'))
const lastList = () => listCalls().at(-1)

// default behaviour of the mock: list + stats
function routes({ list = page([item(1)]), stats = { total: 1, average_score: 82, ai_reviewed: 0 } } = {}) {
  api.mockImplementation(async (path, opts) => {
    if (opts?.method === 'DELETE') return { ok: true }
    if (path === '/api/reviews/stats') return typeof stats === 'function' ? stats() : stats
    if (path.startsWith('/api/reviews?')) return typeof list === 'function' ? list(path) : list
    throw new Error('unexpected ' + path)
  })
}
beforeEach(() => { api.mockReset() })

describe('history helpers', () => {
  it('reads filters from the address and ignores nonsense', () => {
    const f = filtersFromParams(new URLSearchParams('q=solar&language=python&grade=poor&ai=yes&sort=score_low&page=3'))
    expect(f).toEqual({ q: 'solar', language: 'python', grade: 'poor', ai: 'yes', sort: 'score_low', page: 3 })
    expect(filtersFromParams(new URLSearchParams('language=cobol&grade=x&ai=no&sort=random&page=-2&q=' + 'a'.repeat(100)))).toEqual({ q: 'a'.repeat(60), language: 'all', grade: 'all', ai: 'all', sort: 'newest', page: 1 })
    expect(filtersFromParams(new URLSearchParams('page=abc')).page).toBe(1)
    expect(filtersFromParams(new URLSearchParams('')).page).toBe(1)
  })
  it('leaves defaults out of the address and adds page size for the API', () => {
    expect(paramsFromFilters({ q: '', language: 'all', grade: 'all', ai: 'all', sort: 'newest', page: 1 }).toString()).toBe('')
    expect(paramsFromFilters({ q: 'a b', language: 'python', grade: 'all', ai: 'all', sort: 'newest', page: 2 }).toString()).toBe('q=a+b&language=python&page=2')
    expect(apiQuery({ q: '', language: 'all', grade: 'all', ai: 'all', sort: 'newest', page: 1 })).toBe('pageSize=10')
    expect(hasActiveFilters({ q: '', language: 'all', grade: 'all', ai: 'all', sort: 'oldest', page: 3 })).toBe(false)
    expect(hasActiveFilters({ q: 'x', language: 'all', grade: 'all', ai: 'all', sort: 'newest', page: 1 })).toBe(true)
  })
})

describe('Dashboard', () => {
  it('shows stats and review rows with score, grade, counts, badges and links', async () => {
    routes({ list: page([item(1, { ai: true, docs: true, snippet: 'A careful texture generator' }), item(2, { score: null, grade: null, counts: { critical: 0, high: 0, medium: 0, low: 0 }, total_findings: 0 })]), stats: { total: 2, average_score: 82, ai_reviewed: 1 } })
    setup()
    expect(await screen.findByText('Project 1')).toBeTruthy()
    expect(screen.getByText('Average score').nextSibling.textContent).toBe('82')
    expect(screen.getByText('AI reviewed', { selector: 'dt' }).nextSibling.textContent).toBe('1')
    const rows = screen.getAllByRole('listitem')
    const r1 = within(rows[0])
    expect(r1.getByLabelText('Score 82 out of 100, Good')).toBeTruthy()
    expect(r1.getByText('high 1')).toBeTruthy(); expect(r1.getByText('medium 2')).toBeTruthy(); expect(r1.queryByText(/^low/)).toBeNull()
    expect(r1.getByText('AI reviewed')).toBeTruthy(); expect(r1.getByText('Docs')).toBeTruthy()
    expect(r1.getByText(/A careful texture generator…/)).toBeTruthy()
    expect(r1.getByText(/file1\.js · JavaScript/)).toBeTruthy()
    expect(r1.getByRole('link', { name: 'Project 1' }).getAttribute('href')).toBe('/reviews/id-1')
    const r2 = within(rows[1]); expect(r2.getByText('No score')).toBeTruthy(); expect(r2.getByText('No findings')).toBeTruthy()
    expect(screen.getByText('Showing 1 to 2 of 2 reviews')).toBeTruthy()
    expect(lastList()).toBe('/api/reviews?pageSize=10')
  })

  it('opening a review goes to its report', async () => {
    routes(); const { user } = setup()
    await user.click(await screen.findByRole('link', { name: 'Open' }))
    expect(await screen.findByText('Report page')).toBeTruthy()
  })

  it('empty history: invitation to start a review, no filters bar noise', async () => {
    routes({ list: page([]), stats: { total: 0, average_score: null, ai_reviewed: 0 } }); setup()
    expect(await screen.findByText('No reviews yet.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Start a review' }).getAttribute('href')).toBe('/new')
    expect(screen.queryByText('Reviews', { selector: 'dt' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull()
  })

  it('filters change the request, go back to page 1, and appear in the address bar', async () => {
    routes({ list: (p) => page([item(1)], { total: 25, totalPages: 3, page: Number(new URLSearchParams(p.split('?')[1]).get('page') || 1) }) }); const { user } = setup('/?page=2')
    await screen.findByText('Project 1'); expect(lastList()).toBe('/api/reviews?page=2&pageSize=10')
    await user.selectOptions(screen.getByLabelText('Language'), 'python')
    await waitFor(() => expect(lastList()).toBe('/api/reviews?language=python&pageSize=10'))
    expect(where()).toBe('/?language=python')
    await user.selectOptions(screen.getByLabelText('Score'), 'poor')
    await user.selectOptions(screen.getByLabelText('AI review'), 'yes')
    await user.selectOptions(screen.getByLabelText('Sort by'), 'score_low')
    await waitFor(() => expect(lastList()).toBe('/api/reviews?language=python&grade=poor&ai=yes&sort=score_low&pageSize=10'))
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeTruthy()
  })

  it('starts from the filters in the address (so Back from a report keeps your place)', async () => {
    routes(); setup('/?language=python&sort=score_low&page=2&grade=bogus')
    await screen.findByText('Project 1')
    expect(lastList()).toBe('/api/reviews?language=python&sort=score_low&page=2&pageSize=10')
    expect(screen.getByLabelText('Language').value).toBe('python'); expect(screen.getByLabelText('Sort by').value).toBe('score_low'); expect(screen.getByLabelText('Score').value).toBe('all')
  })

  it('search waits for you to stop typing, then asks once and goes to page 1', async () => {
    routes({ list: (p) => page([item(1)], { total: 40, totalPages: 4, page: Number(new URLSearchParams(p.split('?')[1]).get('page') || 1) }) }); const { user } = setup('/?page=3')
    await screen.findByText('Project 1'); const before = listCalls().length
    await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'solar')
    expect(listCalls().length).toBe(before)             // nothing yet
    await waitFor(() => expect(lastList()).toBe('/api/reviews?q=solar&pageSize=10'), { timeout: 2000 })
    expect(listCalls().length).toBe(before + 1)          // one request, not five
    expect(where()).toBe('/?q=solar')
  })

  it('no matches: says so and Clear filters resets everything including the search box', async () => {
    routes({ list: (p) => (p.includes('q=zzz') ? page([]) : page([item(1)])) }); const { user } = setup()
    await screen.findByText('Project 1')
    const box = screen.getByRole('searchbox', { name: 'Search' }); await user.type(box, 'zzz')
    expect(await screen.findByText('No reviews match your search.', {}, { timeout: 2000 })).toBeTruthy()
    await user.click(screen.getAllByRole('button', { name: 'Clear filters' }).at(-1))
    expect(await screen.findByText('Project 1')).toBeTruthy()
    expect(box.value).toBe(''); expect(where()).toBe('/'); expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull()
  })

  it('pagination: Previous is off on page 1, Next moves on, last page turns Next off', async () => {
    routes({ list: (p) => { const n = Number(new URLSearchParams(p.split('?')[1]).get('page') || 1); return page([item(n)], { total: 25, page: n, totalPages: 3 }) } })
    const { user } = setup()
    await screen.findByText('Project 1')
    expect(screen.getByText('Page 1 of 3')).toBeTruthy(); expect(screen.getByText('Showing 1 to 1 of 25 reviews')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Previous' }).disabled).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('Project 2')).toBeTruthy(); expect(where()).toBe('/?page=2'); expect(screen.getByText('Showing 11 to 11 of 25 reviews')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('Project 3')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Next' }).disabled).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Previous' }))
    expect(await screen.findByText('Project 2')).toBeTruthy(); expect(where()).toBe('/?page=2')
  })

  it('if the server moves us to a page that exists, the address follows', async () => {
    routes({ list: page([item(1)], { page: 1, total: 1 }) }); setup('/?page=7')
    await screen.findByText('Project 1'); await waitFor(() => expect(where()).toBe('/'))
  })

  it('delete asks first; Cancel changes nothing; Yes deletes, says so, and reloads the list', async () => {
    let deleted = false
    routes({ list: () => (deleted ? page([item(2)]) : page([item(1), item(2)])), stats: () => ({ total: deleted ? 1 : 2, average_score: 82, ai_reviewed: 0 }) })
    const { user } = setup()
    const row1 = within((await screen.findByText('Project 1')).closest('li'))
    await user.click(row1.getByRole('button', { name: 'Delete' }))
    expect(row1.getByText('Delete this review?')).toBeTruthy()
    await user.click(row1.getByRole('button', { name: 'Cancel' }))
    expect(row1.queryByText('Delete this review?')).toBeNull(); expect(api.mock.calls.some((c) => c[1]?.method === 'DELETE')).toBe(false)
    await user.click(row1.getByRole('button', { name: 'Delete' }))
    deleted = true
    await user.click(row1.getByRole('button', { name: 'Yes, delete' }))
    expect(api).toHaveBeenCalledWith('/api/reviews/id-1', { method: 'DELETE' })
    expect(await screen.findByText('Review deleted.')).toBeTruthy()
    await waitFor(() => expect(screen.queryByText('Project 1')).toBeNull())
    expect(screen.getByText('Project 2')).toBeTruthy(); expect(screen.getByText('Reviews', { selector: 'dt' }).nextSibling.textContent).toBe('1')
  })

  it('a failed delete keeps the row and explains why', async () => {
    routes(); const base = api.getMockImplementation()
    api.mockImplementation(async (p, o) => { if (o?.method === 'DELETE') throw new Error('Could not delete the review'); return base(p, o) })
    const { user } = setup(); const row = within((await screen.findByText('Project 1')).closest('li'))
    await user.click(row.getByRole('button', { name: 'Delete' })); await user.click(row.getByRole('button', { name: 'Yes, delete' }))
    expect((await row.findByRole('alert')).textContent).toMatch(/Could not delete/)
    expect(screen.getByText('Project 1')).toBeTruthy(); expect(row.getByRole('button', { name: 'Yes, delete' }).disabled).toBe(false)
  })

  it('a load error shows a message and Try again works', async () => {
    let fail = true
    routes({ list: () => { if (fail) throw new Error('Could not load your reviews'); return page([item(1)]) } }); const { user } = setup()
    expect((await screen.findByRole('alert')).textContent).toMatch(/Could not load your reviews/)
    fail = false; await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Project 1')).toBeTruthy(); expect(screen.queryByRole('alert')).toBeNull()
  })

  it('a stats failure is silent', async () => {
    routes({ stats: () => { throw new Error('boom') } }); setup()
    expect(await screen.findByText('Project 1')).toBeTruthy(); expect(screen.queryByRole('alert')).toBeNull()
  })

  it('a slow old answer never replaces a newer one', async () => {
    let releaseOld
    api.mockImplementation(async (path) => {
      if (path === '/api/reviews/stats') return { total: 1, average_score: 1, ai_reviewed: 0 }
      if (path.includes('language=python')) return page([item(2, { project_name: 'Python result' })])
      return new Promise((r) => { releaseOld = () => r(page([item(1, { project_name: 'Old result' })])) })
    })
    const { user } = setup()
    await waitFor(() => expect(releaseOld).toBeTruthy())
    await user.selectOptions(screen.getByLabelText('Language'), 'python')
    expect(await screen.findByText('Python result')).toBeTruthy()
    releaseOld(); await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByText('Old result')).toBeNull(); expect(screen.getByText('Python result')).toBeTruthy()
  })
})
