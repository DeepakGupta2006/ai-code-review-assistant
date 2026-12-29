import { it, describe, beforeEach, vi } from 'vitest'
vi.mock('../src/lib/supabase.js', () => import('./helpers/fake-supabase.js'))
import assert from 'node:assert/strict'
import request from 'supertest'
import { db } from './helpers/fake-supabase.js'
import app from '../src/app.js'
import { buildAdminStats } from '../src/lib/adminStats.js'

const A = { Authorization: 'Bearer token-a' }
const B = { Authorization: 'Bearer token-b' }
const NOW = new Date('2026-12-29T12:00:00Z')

function seed() {
  db.profiles = [
    { id: 'user-a', name: 'Alice', email: 'a@example.com', created_at: '2026-12-01T00:00:00Z', is_admin: true, show_on_leaderboard: true },
    { id: 'user-b', name: 'Bob', email: 'b@example.com', created_at: '2026-12-02T00:00:00Z', is_admin: false, show_on_leaderboard: false },
    { id: 'user-c', name: '', email: 'c@example.com', created_at: '2026-12-03T00:00:00Z', is_admin: false },
  ]
  db.projects = [{ id: 'p1', user_id: 'user-a' }, { id: 'p2', user_id: 'user-b' }]
  db.reviews = [
    { id: 'r1', project_id: 'p1', language: 'java', overall_score: 80, created_at: '2026-12-29T01:00:00Z', ai_extras: { status: 'done', docs: { generated_at: '2026-12-29T02:00:00Z' } } },
    { id: 'r2', project_id: 'p1', language: 'java', overall_score: 60, created_at: '2026-12-28T01:00:00Z', ai_extras: null },
    { id: 'r3', project_id: 'p2', language: 'python', overall_score: null, created_at: '2026-11-01T01:00:00Z', ai_extras: { status: 'failed' } },
  ]
  db.review_findings = [{ id: 'f1', review_id: 'r1', severity: 'high' }, { id: 'f2', review_id: 'r1', severity: 'low' }, { id: 'f3', review_id: 'r2', severity: 'low' }]
}

describe('admin numbers', () => {
  beforeEach(seed)
  const stats = () => buildAdminStats({
    profiles: db.profiles, projects: db.projects, findings: db.review_findings,
    reviews: db.reviews.map((r) => ({ ...r, ai_status: r.ai_extras?.status ?? null, docs_at: r.ai_extras?.docs?.generated_at ?? null })),
  }, NOW)
  it('totals', () => {
    const t = stats().totals
    assert.deepEqual(t, { users: 3, admins: 1, activeUsers7d: 1, reviews: 3, aiReviews: 1, docs: 1, findings: 3, averageScore: 70 })
  })
  it('languages, severities and 14 days', () => {
    const s = stats()
    assert.deepEqual(s.byLanguage, [{ language: 'java', count: 2 }, { language: 'python', count: 1 }])
    assert.deepEqual(s.bySeverity.map((x) => x.count), [0, 1, 0, 2])
    assert.equal(s.perDay.length, 14); assert.equal(s.perDay.at(-1).date, '2026-12-29'); assert.equal(s.perDay.at(-1).count, 1); assert.equal(s.perDay.at(-2).count, 1)
  })
  it('users sorted by reviews, empty name handled, no code anywhere', () => {
    const s = stats()
    assert.deepEqual(s.users.map((u) => [u.name, u.reviews]), [['Alice', 2], ['Bob', 1], ['(no name)', 0]])
    assert.equal(s.users[0].lastReview, '2026-12-29T01:00:00Z')
    assert.ok(!JSON.stringify(s).includes('source_code'))
  })
  it('works with nothing in the database', () => {
    const s = buildAdminStats({ profiles: [], projects: [], reviews: [], findings: [] }, NOW)
    assert.equal(s.totals.averageScore, null); assert.equal(s.users.length, 0); assert.equal(s.perDay.length, 14)
  })
})

describe('admin API', () => {
  beforeEach(seed)
  it('needs login', async () => assert.equal((await request(app).get('/api/admin/overview')).status, 401))
  it('a normal user gets 403 and no data', async () => {
    const res = await request(app).get('/api/admin/overview').set(B)
    assert.equal(res.status, 403); assert.deepEqual(res.body, { error: 'Admins only' })
  })
  it('an admin gets the numbers', async () => {
    const res = await request(app).get('/api/admin/overview').set(A)
    assert.equal(res.status, 200); assert.equal(res.body.totals.users, 3); assert.equal(res.body.totals.reviews, 3)
  })
  it('profile tells the website who is an admin', async () => {
    assert.equal((await request(app).get('/api/profile').set(A)).body.is_admin, true)
    assert.equal((await request(app).get('/api/profile').set(B)).body.is_admin, false)
  })
  it('nobody can make themselves admin through the profile route', async () => {
    const res = await request(app).patch('/api/profile').set(B).send({ name: 'Bob', is_admin: true, isAdmin: true })
    assert.equal(res.status, 200)
    assert.equal(db.profiles.find((p) => p.id === 'user-b').is_admin, false)
    assert.equal((await request(app).get('/api/admin/overview').set(B)).status, 403)
  })
})
