import { it, describe, beforeEach } from 'vitest'
import { vi } from 'vitest'
vi.mock('../src/lib/supabase.js', () => import('./helpers/fake-supabase.js'))
import assert from 'node:assert/strict'
import request from 'supertest'
import { db } from './helpers/fake-supabase.js'
import app from '../src/app.js'
import { buildLeaderboard } from '../src/lib/leaderboard.js'

const A = { Authorization: 'Bearer token-a' }
const rev = (user, scores) => scores.map((s, i) => ({ user_id: user, overall_score: s, created_at: `2026-12-${String(i + 1).padStart(2, '0')}T00:00:00Z` }))

describe('leaderboard maths', () => {
  const people = [{ id: 'u1', name: 'Asha' }, { id: 'u2', name: 'Ben' }, { id: 'u3', name: '' }, { id: 'u4', name: 'Dev' }]
  it('best average needs 3 reviews and sorts high to low', () => {
    const b = buildLeaderboard(people, [...rev('u1', [80, 90, 100]), ...rev('u2', [95, 95]), ...rev('u3', [60, 60, 60])], 'u3')
    assert.deepEqual(b.average.map((r) => [r.rank, r.name, r.average]), [[1, 'Asha', 90], [2, 'Anonymous', 60]])
    assert.equal(b.average[1].you, true); assert.equal(b.average[0].you, false)
  })
  it('most improved compares the first 3 with the latest 3 and needs 6 reviews', () => {
    const b = buildLeaderboard(people, [...rev('u1', [40, 40, 40, 70, 70, 70]), ...rev('u2', [50, 50, 50, 50, 50]), ...rev('u4', [90, 90, 90, 80, 80, 80])], 'x')
    assert.deepEqual(b.improved.map((r) => [r.name, r.improvement]), [['Asha', 30]])
  })
  it('ignores reviews without a score and people with no reviews', () => {
    const b = buildLeaderboard(people, [{ user_id: 'u1', overall_score: null, created_at: 'x' }], 'x')
    assert.deepEqual(b, { average: [], improved: [] })
  })
  it('keeps only the top 20', () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ id: 'p' + i, name: 'P' + i }))
    const b = buildLeaderboard(many, many.flatMap((p, i) => rev(p.id, [i, i, i])), 'x')
    assert.equal(b.average.length, 20); assert.equal(b.average[0].average, 29)
  })
})

describe('leaderboard API', () => {
  beforeEach(() => {
    db.profiles = [
      { id: 'user-a', name: 'Alice', email: 'a@example.com', show_on_leaderboard: true },
      { id: 'user-b', name: 'Bob', email: 'b@example.com', show_on_leaderboard: false },
    ]
    db.projects = [{ id: 'p-a', user_id: 'user-a', project_name: 'A' }, { id: 'p-b', user_id: 'user-b', project_name: 'B' }]
    db.reviews = [
      ...[70, 80, 90].map((s, i) => ({ id: 'ra' + i, project_id: 'p-a', overall_score: s, created_at: `2026-12-0${i + 1}T00:00:00Z` })),
      ...[99, 99, 99].map((s, i) => ({ id: 'rb' + i, project_id: 'p-b', overall_score: s, created_at: `2026-12-0${i + 1}T00:00:00Z` })),
    ]
    db.review_findings = []
  })
  it('needs login', async () => assert.equal((await request(app).get('/api/leaderboard')).status, 401))
  it('lists only people who opted in, with names and numbers but no email', async () => {
    const res = await request(app).get('/api/leaderboard').set(A)
    assert.equal(res.status, 200)
    assert.deepEqual(res.body.average.map((r) => [r.name, r.average, r.reviews, r.you]), [['Alice', 80, 3, true]])
    assert.equal(res.body.players, 1)
    assert.ok(!JSON.stringify(res.body).includes('example.com'))
  })
  it('works when nobody opted in', async () => {
    db.profiles.forEach((p) => { p.show_on_leaderboard = false })
    const res = await request(app).get('/api/leaderboard').set(A)
    assert.equal(res.status, 200); assert.deepEqual(res.body.average, []); assert.equal(res.body.players, 0)
  })
  it('profile can switch the setting on and off, and only with a true/false value', async () => {
    const on = await request(app).patch('/api/profile').set(A).send({ name: 'Alice', showOnLeaderboard: false })
    assert.equal(on.status, 200); assert.equal(db.profiles[0].show_on_leaderboard, false)
    const bad = await request(app).patch('/api/profile').set(A).send({ name: 'Alice', showOnLeaderboard: 'yes' })
    assert.equal(bad.status, 400)
    const keep = await request(app).patch('/api/profile').set(A).send({ name: 'Alice 2' })
    assert.equal(keep.status, 200); assert.equal(db.profiles[0].show_on_leaderboard, false)
  })
})
