import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, within, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

vi.mock('../src/lib/api', () => ({ api: vi.fn() }))
vi.mock('../src/lib/supabase', () => ({ supabase: { auth: { signOut: vi.fn() } } }))
import { api } from '../src/lib/api'
import Admin from '../src/pages/Admin'
import Layout from '../src/components/Layout'

afterEach(cleanup)
beforeEach(() => api.mockReset())

const data = {
  totals: { users: 5, admins: 1, activeUsers7d: 2, reviews: 40, aiReviews: 9, docs: 4, findings: 120, averageScore: 71.5 },
  byLanguage: [{ language: 'java', count: 30 }, { language: 'cpp', count: 10 }],
  bySeverity: [{ severity: 'critical', count: 1 }, { severity: 'high', count: 5 }, { severity: 'medium', count: 0 }, { severity: 'low', count: 9 }],
  perDay: [{ date: '2026-12-28', count: 3 }, { date: '2026-12-29', count: 0 }],
  users: [{ id: 'u1', name: 'Asha', email: 'asha@example.com', joined: '2026-12-01T00:00:00Z', reviews: 12, lastReview: '2026-12-29T00:00:00Z', isAdmin: true, onLeaderboard: true }],
}

describe('Admin page', () => {
  it('shows tiles, bars with numbers, and the users table', async () => {
    api.mockResolvedValueOnce(data)
    render(<Admin />)
    expect(await screen.findByText('71.5')).toBeTruthy()
    const langs = screen.getByRole('region', { name: 'Reviews by language' })
    expect(within(langs).getByText('Java')).toBeTruthy(); expect(within(langs).getByText('C++')).toBeTruthy(); expect(within(langs).getByText('30')).toBeTruthy()
    expect(screen.getByRole('table', { name: 'All users' })).toBeTruthy()
    expect(screen.getByText('asha@example.com')).toBeTruthy()
    expect(screen.getByText('admin, leaderboard')).toBeTruthy()
    expect(api).toHaveBeenCalledWith('/api/admin/overview')
  })
  it('a non-admin sees the server message', async () => {
    api.mockRejectedValueOnce(new Error('Admins only'))
    render(<Admin />)
    expect((await screen.findByRole('alert')).textContent).toBe('Admins only')
  })
})

describe('Admin link in the menu', () => {
  const app = () => render(<MemoryRouter><Routes><Route element={<Layout />}><Route path="/" element={<p>Home</p>} /></Route></Routes></MemoryRouter>)
  it('is shown to admins', async () => {
    api.mockResolvedValueOnce({ name: 'A', is_admin: true })
    app()
    expect(await screen.findByRole('link', { name: 'Admin' })).toBeTruthy()
  })
  it('is hidden from normal users and when the profile cannot load', async () => {
    api.mockResolvedValueOnce({ name: 'A', is_admin: false })
    app()
    await waitFor(() => expect(api).toHaveBeenCalled())
    expect(screen.queryByRole('link', { name: 'Admin' })).toBeNull()
    cleanup(); api.mockRejectedValueOnce(new Error('x')); app()
    await waitFor(() => expect(api).toHaveBeenCalledTimes(2))
    expect(screen.queryByRole('link', { name: 'Admin' })).toBeNull()
  })
})
