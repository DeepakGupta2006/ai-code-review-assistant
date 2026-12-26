import { vi, it, describe, beforeEach } from 'vitest'
import assert from 'node:assert/strict'
import request from 'supertest'

// Small limits for this file only. vi.hoisted runs before the app is imported.
vi.hoisted(() => {
  process.env.RATE_LIMIT_CREATE = '3'
  process.env.RATE_LIMIT_AI = '2'
  process.env.RATE_LIMIT_API = '100000'
})
vi.mock('../src/lib/supabase.js', () => import('./helpers/fake-supabase.js'))
import { db } from './helpers/fake-supabase.js'
import app from '../src/app.js'
import { makeLimiter } from '../src/middleware/limits.js'
import express from 'express'

const A = { Authorization: 'Bearer token-a' }
const B = { Authorization: 'Bearer token-b' }
const ID = '11111111-1111-4111-8111-111111111111'

beforeEach(() => { db.profiles = []; db.projects = []; db.reviews = []; db.review_findings = [] })

describe('rate limits on the real routes', () => {
  it('creating reviews: the 4th in a row is 429 with a friendly message and Retry-After', async () => {
    const make = (h) => request(app).post('/api/reviews').set(h).send({ language: 'python', code: 'x = 1\n' })
    for (let i = 0; i < 3; i++) assert.equal((await make(A)).status, 201)
    const blocked = await make(A)
    assert.equal(blocked.status, 429)
    assert.match(blocked.body.error, /creating reviews very quickly/)
    assert.ok(blocked.headers['retry-after'] || blocked.headers['ratelimit'])
    assert.equal(db.reviews.length, 3) // the blocked request saved nothing
  })
  it('the limit is per user: Bob is not blocked because Alice was', async () => {
    const res = await request(app).post('/api/reviews').set(B).send({ language: 'python', code: 'x = 1\n' })
    assert.equal(res.status, 201)
  })
  it('AI and docs share one limit per user (2 allowed, the 3rd is 429)', async () => {
    // unknown ids answer 404, but each attempt still counts toward the limit
    assert.equal((await request(app).post(`/api/reviews/${ID}/ai`).set(B)).status, 404)
    assert.equal((await request(app).post(`/api/reviews/${ID}/docs`).set(B)).status, 404)
    const blocked = await request(app).post(`/api/reviews/${ID}/ai`).set(B)
    assert.equal(blocked.status, 429); assert.match(blocked.body.error, /AI a lot/)
    // reading is never limited by this
    assert.equal((await request(app).get(`/api/reviews/${ID}`).set(B)).status, 404)
  })
  it('a request without a login is rejected before it uses up anyone\'s limit', async () => {
    for (let i = 0; i < 5; i++) assert.equal((await request(app).post(`/api/reviews/${ID}/ai`)).status, 401)
  })
})

describe('makeLimiter', () => {
  it('counts per user when logged in and per IP otherwise, and resets by key', async () => {
    const small = express()
    small.set('trust proxy', 1)
    small.use((req, res, next) => { if (req.headers['x-user']) req.user = { id: req.headers['x-user'] }; next() })
    small.use(makeLimiter({ windowMs: 60000, limit: 2, message: 'slow down' }))
    small.get('/', (req, res) => res.json({ ok: true }))
    const hit = (h = {}) => request(small).get('/').set(h)
    assert.equal((await hit({ 'x-user': 'u1' })).status, 200)
    assert.equal((await hit({ 'x-user': 'u1' })).status, 200)
    const blocked = await hit({ 'x-user': 'u1' })
    assert.equal(blocked.status, 429); assert.deepEqual(blocked.body, { error: 'slow down' })
    assert.equal((await hit({ 'x-user': 'u2' })).status, 200)
    // anonymous callers are counted by IP (X-Forwarded-For, because of trust proxy)
    assert.equal((await hit({ 'x-forwarded-for': '9.9.9.9' })).status, 200)
    assert.equal((await hit({ 'x-forwarded-for': '9.9.9.9' })).status, 200)
    assert.equal((await hit({ 'x-forwarded-for': '9.9.9.9' })).status, 429)
    assert.equal((await hit({ 'x-forwarded-for': '8.8.8.8' })).status, 200)
  })
})
