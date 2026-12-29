import { it, describe, beforeEach, afterEach, vi } from 'vitest'
vi.mock('../src/lib/supabase.js', () => import('./helpers/fake-supabase.js'))
import assert from 'node:assert/strict'
import request from 'supertest'
import { db } from './helpers/fake-supabase.js'
import app from '../src/app.js'
import { mailEnabled, sendMail, allowMail, resetMailLimits } from '../src/lib/mail.js'
import { buildEmail } from '../src/lib/emailTemplate.js'
import { notifyReviews } from '../src/lib/notify.js'

const A = { Authorization: 'Bearer token-a' }
const KEY = 'TEST_BREVO_KEY_999'
const realFetch = globalThis.fetch
let calls = []
let reply = { ok: true, status: 201, text: async () => '' }

function setup(on = true) {
  if (on) { process.env.BREVO_API_KEY = KEY; process.env.MAIL_FROM = 'sender@example.com' } else { delete process.env.BREVO_API_KEY; delete process.env.MAIL_FROM }
  process.env.CLIENT_ORIGIN = 'https://app.example.com'
  calls = []; reply = { ok: true, status: 201, text: async () => '' }
  globalThis.fetch = async (url, opts) => {
    if (!String(url).includes('brevo.com')) return realFetch(url, opts)
    calls.push({ url: String(url), opts, body: JSON.parse(opts.body) })
    if (reply.throw) throw Object.assign(new Error('x'), { name: 'TimeoutError' })
    return reply
  }
  resetMailLimits()
  db.profiles = [
    { id: 'user-a', name: 'Alice', email: 'a@example.com', email_notifications: true },
    { id: 'user-b', name: 'Bob', email: 'b@example.com', email_notifications: false },
  ]
  db.projects = [{ id: 'p1', user_id: 'user-a', project_name: 'Shop' }]
  db.reviews = [{ id: 'r1', project_id: 'p1', language: 'java', file_name: null, overall_score: 66, created_at: '2026-12-29T00:00:00Z' }]
  db.review_findings = [{ id: 'f1', review_id: 'r1', severity: 'high' }, { id: 'f2', review_id: 'r1', severity: 'low' }]
}
afterEach(() => { globalThis.fetch = realFetch; delete process.env.BREVO_API_KEY; delete process.env.MAIL_FROM })

describe('sending', () => {
  beforeEach(() => setup())
  it('does nothing when it is not configured', async () => {
    setup(false)
    assert.equal(mailEnabled(), false)
    assert.deepEqual(await sendMail({ to: 'x@y.z', subject: 's', html: 'h', text: 't' }), { ok: false, reason: 'not_configured' })
    assert.equal(calls.length, 0)
  })
  it('posts to Brevo with the key in a header only', async () => {
    const out = await sendMail({ to: 'x@y.z', subject: 'Hi', html: '<p>h</p>', text: 't' })
    assert.deepEqual(out, { ok: true })
    const c = calls[0]
    assert.equal(c.url, 'https://api.brevo.com/v3/smtp/email')
    assert.equal(c.opts.headers['api-key'], KEY)
    assert.ok(!c.opts.body.includes(KEY))
    assert.deepEqual(c.body.to, [{ email: 'x@y.z' }]); assert.equal(c.body.sender.email, 'sender@example.com'); assert.equal(c.body.subject, 'Hi')
  })
  it('a refusal or a network error returns ok:false and never throws or logs the key', async () => {
    const logged = []; const spy = vi.spyOn(console, 'error').mockImplementation((...a) => logged.push(a.join(' ')))
    reply = { ok: false, status: 401, text: async () => 'unauthorized' }
    assert.deepEqual(await sendMail({ to: 'x@y.z', subject: 's', html: 'h', text: 't' }), { ok: false, reason: 'http_401' })
    reply = { throw: true }
    assert.deepEqual(await sendMail({ to: 'x@y.z', subject: 's', html: 'h', text: 't' }), { ok: false, reason: 'network' })
    spy.mockRestore()
    assert.ok(!logged.join('\n').includes(KEY))
  })
  it('allows a limited number per person per hour', () => {
    assert.equal(allowMail('u', 2, 1000), true); assert.equal(allowMail('u', 2, 2000), true); assert.equal(allowMail('u', 2, 3000), false)
    assert.equal(allowMail('other', 2, 3000), true)
    assert.equal(allowMail('u', 2, 1000 + 3600001), true)
  })
})

describe('email text', () => {
  it('lists reviews with score, counts and links, and escapes HTML', () => {
    const m = buildEmail({ name: '<b>Eve</b>', kind: 'static', appUrl: 'https://app.example.com', reviews: [{ id: 'r1', title: 'A <script>x</script>', language: 'cpp', score: 43, counts: { critical: 1, high: 2, medium: 3, low: 4 } }] })
    assert.equal(m.subject, 'Your code review is ready')
    assert.match(m.text, /A <script>x<\/script> \(C\+\+\): 43\/100 \(Poor\)/)
    assert.match(m.text, /1 critical, 2 high, 3 medium, 4 low/)
    assert.match(m.text, /https:\/\/app\.example\.com\/reviews\/r1/)
    assert.ok(!m.html.includes('<script>')); assert.ok(!m.html.includes('<b>Eve'))
  })
  it('subjects for AI and for many files; scoreless review is fine', () => {
    const r = (id) => ({ id, title: id, language: 'go', score: null, counts: { critical: 0, high: 0, medium: 0, low: 0 } })
    assert.equal(buildEmail({ name: '', kind: 'ai', appUrl: 'x', reviews: [r('a')] }).subject, 'Your AI review is ready')
    const many = buildEmail({ name: '', kind: 'static', appUrl: 'x', reviews: Array.from({ length: 12 }, (_, i) => r('r' + i)) })
    assert.equal(many.subject, 'Your 12 code reviews are ready'); assert.match(many.text, /and 2 more/); assert.match(many.text, /no score/)
  })
})

describe('who gets an email', () => {
  beforeEach(() => setup())
  it('an opted-in owner gets one email with the right numbers', async () => {
    const out = await notifyReviews('user-a', ['r1'], 'static')
    assert.equal(out.sent, true); assert.equal(calls.length, 1)
    assert.deepEqual(calls[0].body.to, [{ email: 'a@example.com' }])
    assert.match(calls[0].body.textContent, /Shop \(Java\): 66\/100 \(Needs work\)/)
    assert.match(calls[0].body.textContent, /1 high, 0 medium, 1 low|0 critical, 1 high, 0 medium, 1 low/)
  })
  it('nobody is emailed when they did not opt in, when mail is off, or about someone else\'s review', async () => {
    assert.equal((await notifyReviews('user-b', ['r1'])).reason, 'opted_out')
    assert.equal((await notifyReviews('user-a', ['nope'])).reason, 'no_reviews')
    db.profiles.push({ id: 'user-c', name: 'C', email: 'c@example.com', email_notifications: true })
    assert.equal((await notifyReviews('user-c', ['r1'])).reason, 'no_reviews') // r1 belongs to user-a
    setup(false)
    assert.equal((await notifyReviews('user-a', ['r1'])).reason, 'off')
    assert.equal(calls.length, 0)
  })
  it('a failing email service never throws', async () => {
    reply = { ok: false, status: 500, text: async () => '' }
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    assert.equal((await notifyReviews('user-a', ['r1'])).sent, false)
    spy.mockRestore()
  })
  it('creating a review sends an email for an opted-in user (and the response does not wait for it)', async () => {
    const res = await request(app).post('/api/reviews').set(A).send({ code: 'const a = 1\n', language: 'javascript' })
    assert.equal(res.status, 201)
    await vi.waitFor(() => assert.equal(calls.length, 1))
    assert.match(calls[0].body.subject, /ready/)
  })
})

describe('profile and test email', () => {
  beforeEach(() => setup())
  it('profile shows the setting and whether the server can send mail', async () => {
    const res = await request(app).get('/api/profile').set(A)
    assert.equal(res.body.email_notifications, true); assert.equal(res.body.mail_available, true)
    setup(false)
    assert.equal((await request(app).get('/api/profile').set(A)).body.mail_available, false)
  })
  it('the setting can be switched, only with true or false', async () => {
    const off = await request(app).patch('/api/profile').set(A).send({ name: 'Alice', emailNotifications: false })
    assert.equal(off.status, 200); assert.equal(db.profiles[0].email_notifications, false)
    assert.equal((await request(app).patch('/api/profile').set(A).send({ name: 'Alice', emailNotifications: 'yes' })).status, 400)
    assert.equal((await request(app).patch('/api/profile').set(A).send({ name: 'Alice 2' })).status, 200)
    assert.equal(db.profiles[0].email_notifications, false)
  })
  it('test email: needs login, 503 when off, sends to your own address, capped at 3 an hour', async () => {
    assert.equal((await request(app).post('/api/profile/test-email')).status, 401)
    setup(false)
    assert.equal((await request(app).post('/api/profile/test-email').set(A)).status, 503)
    setup()
    const ok = await request(app).post('/api/profile/test-email').set(A)
    assert.equal(ok.status, 200); assert.deepEqual(calls[0].body.to, [{ email: 'a@example.com' }])
    await request(app).post('/api/profile/test-email').set(A); await request(app).post('/api/profile/test-email').set(A)
    assert.equal((await request(app).post('/api/profile/test-email').set(A)).status, 429)
  })
  it('test email: a refusal gives a clear 502', async () => {
    reply = { ok: false, status: 400, text: async () => 'bad sender' }
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await request(app).post('/api/profile/test-email').set(A)
    spy.mockRestore()
    assert.equal(res.status, 502); assert.match(res.body.error, /sender address and API key/)
  })
})
