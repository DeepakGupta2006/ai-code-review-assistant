import { vi, it, describe } from 'vitest'
import assert from 'node:assert/strict'
import request from 'supertest'

// This file runs with CLIENT_ORIGIN set, the way the deployed server runs
vi.hoisted(() => {
  process.env.CLIENT_ORIGIN = 'https://my-app.vercel.app/, http://localhost:5173'
})
vi.mock('../src/lib/supabase.js', () => import('./helpers/fake-supabase.js'))
import app from '../src/app.js'

const preflight = (origin) =>
  request(app)
    .options('/api/reviews')
    .set('Origin', origin)
    .set('Access-Control-Request-Method', 'GET')
    .set('Access-Control-Request-Headers', 'authorization')

describe('CORS with CLIENT_ORIGIN set', () => {
  it('allows the deployed website (a trailing slash in the setting is ignored)', async () => {
    const res = await preflight('https://my-app.vercel.app')
    assert.equal(res.headers['access-control-allow-origin'], 'https://my-app.vercel.app')
    assert.match(res.headers['access-control-allow-headers'], /authorization/i)
  })
  it('allows localhost when it is in the list', async () => {
    const res = await preflight('http://localhost:5173')
    assert.equal(res.headers['access-control-allow-origin'], 'http://localhost:5173')
  })
  it('does not allow any other website', async () => {
    const res = await preflight('https://evil.example.com')
    assert.equal(res.headers['access-control-allow-origin'], undefined)
    const get = await request(app).get('/health').set('Origin', 'https://evil.example.com')
    assert.equal(get.headers['access-control-allow-origin'], undefined)
  })
})
