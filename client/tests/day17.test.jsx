import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../src/lib/api', () => ({ api: vi.fn() }))
import { api } from '../src/lib/api'
import AiPanel from '../src/components/AiPanel'
import Profile from '../src/pages/Profile'
import Leaderboard from '../src/pages/Leaderboard'

afterEach(cleanup)
beforeEach(() => api.mockReset())

const ai = {
  status: 'done', summary: 'Fine.', strengths: [], improvements: [], model: 'm',
  refactors: [
    { title: 'Use const', line_number: 3, why: 'It cannot change.', before: 'var a = 1', after: 'const a = 1' },
    { title: 'Early return', line_number: null, why: '', before: 'if (x) { y() }', after: 'if (!x) return\ny()' },
  ],
}

describe('refactoring ideas', () => {
  it('shows each idea with Before and After code, as plain text', () => {
    render(<AiPanel ai={{ ...ai, refactors: [{ ...ai.refactors[0], after: '<img src=x onerror=alert(1)>' }] }} onRun={() => {}} />)
    const card = screen.getByRole('article', { name: 'Refactoring: Use const' })
    expect(within(card).getByText('line 3')).toBeTruthy()
    expect(within(card).getByLabelText('Before code').textContent).toBe('var a = 1')
    expect(within(card).getByLabelText('After code').textContent).toBe('<img src=x onerror=alert(1)>')
    expect(card.querySelector('img')).toBeNull()
  })
  it('hides the section when there are no ideas', () => {
    render(<AiPanel ai={{ ...ai, refactors: [] }} onRun={() => {}} />)
    expect(screen.queryByText('Refactoring ideas')).toBeNull()
    cleanup()
    render(<AiPanel ai={{ ...ai, refactors: undefined }} onRun={() => {}} />)
    expect(screen.queryByText('Refactoring ideas')).toBeNull()
  })
  it('Copy puts the After code on the clipboard', async () => {
    const user = userEvent.setup()
    render(<AiPanel ai={ai} onRun={() => {}} />)
    await user.click(screen.getAllByRole('button', { name: 'Copy' })[0])
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeTruthy()
    expect(await navigator.clipboard.readText()).toBe('const a = 1')
  })
})

describe('profile leaderboard switch', () => {
  it('is off by default and is sent when saving', async () => {
    api.mockResolvedValueOnce({ name: 'Asha', email: 'a@x.com', show_on_leaderboard: false })
    const user = userEvent.setup()
    render(<Profile />)
    const box = await screen.findByRole('checkbox', { name: /show me on the leaderboard/i })
    expect(box.checked).toBe(false)
    await user.click(box)
    api.mockResolvedValueOnce({ name: 'Asha', email: 'a@x.com', show_on_leaderboard: true })
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(api).toHaveBeenLastCalledWith('/api/profile', { method: 'PATCH', body: JSON.stringify({ name: 'Asha', showOnLeaderboard: true, emailNotifications: false }) })
    expect(await screen.findByText('Saved.')).toBeTruthy()
  })
})

describe('leaderboard page', () => {
  const data = {
    average: [{ rank: 1, name: 'Asha', average: 91.5, best: 99, reviews: 8, you: false }, { rank: 2, name: 'Me', average: 80, best: 90, reviews: 4, you: true }],
    improved: [{ rank: 1, name: 'Ben', improvement: 25.3, average: 70, best: 90, reviews: 7, you: false }],
    minForAverage: 3, minForImproved: 6, players: 3,
  }
  it('shows the ranking, marks you, and switches tabs', async () => {
    api.mockResolvedValueOnce(data)
    const user = userEvent.setup()
    render(<MemoryRouter><Leaderboard /></MemoryRouter>)
    expect(await screen.findByText('Asha')).toBeTruthy()
    expect(screen.getByText('91.5')).toBeTruthy()
    expect(screen.getByText('you')).toBeTruthy()
    await user.click(screen.getByRole('tab', { name: 'Most improved' }))
    expect(screen.getByText('+25.3')).toBeTruthy()
    expect(screen.queryByText('Asha')).toBeNull()
    expect(screen.getByText(/at least 6 reviews/)).toBeTruthy()
  })
  it('explains an empty board and shows errors', async () => {
    api.mockResolvedValueOnce({ ...data, average: [], players: 0 })
    render(<MemoryRouter><Leaderboard /></MemoryRouter>)
    expect(await screen.findByText(/Nobody is here yet/)).toBeTruthy()
    cleanup()
    api.mockRejectedValueOnce(new Error('Could not load the leaderboard'))
    render(<MemoryRouter><Leaderboard /></MemoryRouter>)
    expect((await screen.findByRole('alert')).textContent).toMatch(/Could not load/)
  })
})

describe('profile email notifications', () => {
  it('shows the switch, sends it with Save, and can send a test email', async () => {
    api.mockResolvedValueOnce({ name: 'Asha', email: 'a@x.com', show_on_leaderboard: false, email_notifications: false, mail_available: true })
    const user = userEvent.setup()
    render(<Profile />)
    const box = await screen.findByRole('checkbox', { name: /email me when a review is finished/i })
    expect(box.checked).toBe(false); expect(box.disabled).toBe(false)
    await user.click(box)
    api.mockResolvedValueOnce({ name: 'Asha', email: 'a@x.com', email_notifications: true, mail_available: true })
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(api).toHaveBeenLastCalledWith('/api/profile', { method: 'PATCH', body: JSON.stringify({ name: 'Asha', showOnLeaderboard: false, emailNotifications: true }) })
    api.mockResolvedValueOnce({ ok: true })
    await user.click(screen.getByRole('button', { name: 'Send me a test email' }))
    expect(api).toHaveBeenLastCalledWith('/api/profile/test-email', { method: 'POST' })
    expect(await screen.findByText(/Test email sent to a@x.com/)).toBeTruthy()
  })
  it('is switched off and explained when the server has no email set up', async () => {
    api.mockResolvedValueOnce({ name: 'Asha', email: 'a@x.com', mail_available: false })
    render(<Profile />)
    const box = await screen.findByRole('checkbox', { name: /email me when a review is finished/i })
    expect(box.disabled).toBe(true)
    expect(screen.getByText(/email is not set up on the server/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Send me a test email' })).toBeNull()
  })
  it('shows a clear message when the test email fails', async () => {
    api.mockResolvedValueOnce({ name: 'Asha', email: 'a@x.com', mail_available: true })
    const user = userEvent.setup()
    render(<Profile />)
    api.mockRejectedValueOnce(new Error('The email service refused the message.'))
    await user.click(await screen.findByRole('button', { name: 'Send me a test email' }))
    expect(await screen.findByText(/refused the message/)).toBeTruthy()
  })
})
