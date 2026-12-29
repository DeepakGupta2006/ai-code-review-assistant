// End-to-end tests of the real Express app (src/app.js) with Supertest.
// Supabase is replaced by a small in-memory fake, so these tests need no internet and no database.
import { vi, it, describe, beforeEach } from 'vitest'
import assert from 'node:assert/strict'
import request from 'supertest'
vi.mock('../src/lib/supabase.js', () => import('./helpers/fake-supabase.js'))
import { db } from './helpers/fake-supabase.js'
import app from '../src/app.js'

const A = { Authorization: 'Bearer token-a' }
const B = { Authorization: 'Bearer token-b' }
const CODE = 'const total = 1 + 2\nconsole.log(total)\n'

beforeEach(() => {
  db.profiles = [
    { id: 'user-a', name: 'Alice', email: 'a@example.com', created_at: '2026-12-01T00:00:00Z' },
    { id: 'user-b', name: 'Bob', email: 'b@example.com', created_at: '2026-12-02T00:00:00Z' },
  ]
  db.projects = []; db.reviews = []; db.review_findings = []
})

const paste = (body, headers = A) => request(app).post('/api/reviews').set(headers).send(body)

describe('health and errors', () => {
  it('GET /health answers without logging in', async () => {
    const res = await request(app).get('/health')
    assert.equal(res.status, 200); assert.deepEqual(res.body, { ok: true })
  })
  it('broken JSON gives a clean 400 (no stack trace)', async () => {
    const res = await request(app).post('/api/reviews').set(A).set('Content-Type', 'application/json').send('{"code": ')
    assert.equal(res.status, 400); assert.deepEqual(res.body, { error: 'Invalid request' })
  })
  it('a body over 1 MB gives 413', async () => {
    const res = await paste({ language: 'javascript', code: 'x'.repeat(1_100_000) })
    assert.equal(res.status, 413); assert.equal(res.body.error, 'Request is too large')
  })
})

describe('authentication', () => {
  const protectedRoutes = [
    ['get', '/api/profile'], ['patch', '/api/profile'], ['get', '/api/reviews'], ['get', '/api/reviews/stats'],
    ['post', '/api/reviews'], ['post', '/api/reviews/upload'], ['get', '/api/reviews/11111111-1111-4111-8111-111111111111'],
    ['delete', '/api/reviews/11111111-1111-4111-8111-111111111111'], ['post', '/api/reviews/11111111-1111-4111-8111-111111111111/ai'],
    ['post', '/api/reviews/11111111-1111-4111-8111-111111111111/docs'],
  ]
  for (const [method, path] of protectedRoutes) {
    it(`${method.toUpperCase()} ${path} without a token is 401`, async () => {
      const res = await request(app)[method](path)
      assert.equal(res.status, 401); assert.equal(res.body.error, 'Please log in')
    })
  }
  it('a wrong scheme is 401', async () => {
    const res = await request(app).get('/api/profile').set('Authorization', 'Basic token-a')
    assert.equal(res.status, 401)
  })
  it('an invalid or expired token is 401 with a clear message', async () => {
    const res = await request(app).get('/api/profile').set('Authorization', 'Bearer nope')
    assert.equal(res.status, 401); assert.equal(res.body.error, 'Session expired, log in again')
  })
})

describe('profile', () => {
  it('returns only my own profile', async () => {
    const res = await request(app).get('/api/profile').set(A)
    assert.equal(res.status, 200); assert.equal(res.body.name, 'Alice'); assert.equal(res.body.email, 'a@example.com')
  })
  it('PATCH saves a trimmed name and leaves other users alone', async () => {
    const res = await request(app).patch('/api/profile').set(A).send({ name: '  Alice Smith  ' })
    assert.equal(res.status, 200); assert.equal(res.body.name, 'Alice Smith')
    assert.equal(db.profiles.find((p) => p.id === 'user-b').name, 'Bob')
  })
  for (const [label, name] of [['empty', ''], ['spaces only', '   '], ['too long', 'x'.repeat(61)], ['a number', 42], ['missing', undefined]]) {
    it(`PATCH rejects a name that is ${label}`, async () => {
      const res = await request(app).patch('/api/profile').set(A).send({ name })
      assert.equal(res.status, 400); assert.equal(res.body.error, 'Name must be 1 to 60 characters')
      assert.equal(db.profiles.find((p) => p.id === 'user-a').name, 'Alice')
    })
  }
})

describe('creating a review by pasting code', () => {
  it('saves it, runs the analysis and returns an id I can open', async () => {
    const res = await paste({ projectName: 'Shop', language: 'javascript', code: CODE })
    assert.equal(res.status, 201); assert.match(res.body.id, /^[0-9a-f-]{36}$/)
    const report = await request(app).get(`/api/reviews/${res.body.id}`).set(A)
    assert.equal(report.status, 200)
    assert.equal(report.body.language, 'javascript'); assert.equal(report.body.code, CODE); assert.equal(report.body.project_name, 'Shop')
    assert.equal(typeof report.body.score.value, 'number'); assert.ok(['Excellent', 'Good', 'Needs work', 'Poor'].includes(report.body.score.grade)); assert.ok(report.body.static?.ran.length > 0)
    assert.equal(report.body.complexity.functions, 0)
  })
  it('an empty project name becomes "Untitled review"', async () => {
    const res = await paste({ projectName: '  ', language: 'python', code: 'print(1)\n' })
    assert.equal(res.status, 201)
    assert.equal(db.projects[0].project_name, 'Untitled review')
  })
  const bad = [
    ['no language', { code: CODE }, 'Choose a language from the list'],
    ['an unsupported language', { language: 'cobol', code: CODE }, 'Choose a language from the list'],
    ['no code', { language: 'python' }, 'Please paste some code'],
    ['empty code', { language: 'python', code: '' }, 'Please paste some code'],
    ['only spaces', { language: 'python', code: '   \n  ' }, 'Please paste some code'],
    ['code as a number', { language: 'python', code: 5 }, 'Please paste some code'],
    ['over 100000 characters', { language: 'javascript', code: 'a'.repeat(100001) }, 'Code is too long (max 100000 characters)'],
    ['over 1000 lines', { language: 'javascript', code: 'a\n'.repeat(1001) }, 'Code is too long (max 1000 lines)'],
    ['a project name over 80 characters', { language: 'python', code: 'x = 1', projectName: 'p'.repeat(81) }, null],
  ]
  for (const [label, body, message] of bad) {
    it(`rejects ${label} and saves nothing`, async () => {
      const res = await paste(body)
      assert.equal(res.status, 400); if (message) assert.equal(res.body.error, message)
      assert.equal(db.projects.length + db.reviews.length, 0)
    })
  }
  it('accepts exactly 1000 lines', async () => {
    const res = await paste({ language: 'javascript', code: 'console.log(1)\n'.repeat(999) + 'console.log(2)' })
    assert.equal(res.status, 201)
  })
})

describe('uploading files', () => {
  const upload = (files, fields = {}) => {
    const r = request(app).post('/api/reviews/upload').set(A)
    for (const [k, v] of Object.entries(fields)) r.field(k, v)
    for (const [name, content] of files) r.attach('files', Buffer.isBuffer(content) ? content : Buffer.from(content), name)
    return r
  }
  it('one .js file makes one review with the file name', async () => {
    const res = await upload([['shop.js', CODE]], { projectName: 'Shop' })
    assert.equal(res.status, 201); assert.equal(res.body.ids.length, 1)
    assert.equal(db.reviews[0].file_name, 'shop.js'); assert.equal(db.reviews[0].language, 'javascript')
  })
  it('several files make one project with one review each, in the right languages', async () => {
    const res = await upload([['a.js', CODE], ['b.jsx', 'export const B = () => null\n'], ['c.py', 'print(1)\n']])
    assert.equal(res.status, 201); assert.equal(res.body.ids.length, 3)
    assert.equal(db.projects.length, 1)
    assert.deepEqual(db.reviews.map((r) => r.language), ['javascript', 'javascript', 'python'])
  })
  it('a folder path in the file name is dropped', async () => {
    const res = await upload([['../../etc/shop.js', CODE]])
    assert.equal(res.status, 201); assert.equal(db.reviews[0].file_name, 'shop.js')
  })
  const bad = [
    ['no files', [], 'Please choose at least one file'],
    ['a .txt file', [['notes.txt', 'hello']], '"notes.txt" is not allowed. Upload source code files only (for example .js, .ts, .py, .java, .c, .cpp, .cs, .go, .php or .rs)'],
    ['a .exe file', [['virus.exe', 'MZ']], null],
    ['an empty file', [['empty.js', '']], '"empty.js" is empty'],
    ['a file of only spaces', [['blank.py', '  \n ']], '"blank.py" is empty'],
    ['a binary file named .js', [['fake.js', Buffer.from([0x4d, 0x5a, 0, 1, 2])]], '"fake.js" is not a text file'],
    ['a file over 200 KB', [['big.js', 'a'.repeat(200 * 1024 + 1)]], 'A file is too large. The limit is 200 KB per file'],
    ['more than 5 files', Array.from({ length: 6 }, (_, i) => [`f${i}.js`, CODE]), 'You can upload at most 5 files'],
    ['a file over 1000 lines', [['long.js', 'a\n'.repeat(1001)]], '"long.js" is too long (max 1000 lines)'],
  ]
  for (const [label, files, message] of bad) {
    it(`rejects ${label} and saves nothing`, async () => {
      const res = await upload(files)
      assert.equal(res.status, 400); if (message) assert.equal(res.body.error, message)
      assert.equal(db.projects.length + db.reviews.length, 0)
    })
  }
  it('rejects a project name over 80 characters', async () => {
    const res = await upload([['a.js', CODE]], { projectName: 'p'.repeat(81) })
    assert.equal(res.status, 400); assert.equal(res.body.error, 'Project name is too long')
  })
})

describe("one user can never touch another user's reviews", () => {
  async function aliceReview() {
    const res = await paste({ language: 'javascript', code: CODE })
    return res.body.id
  }
  it('GET, AI, docs and delete all say 404 for someone else', async () => {
    const id = await aliceReview()
    assert.equal((await request(app).get(`/api/reviews/${id}`).set(B)).status, 404)
    assert.equal((await request(app).post(`/api/reviews/${id}/ai`).set(B)).status, 404)
    assert.equal((await request(app).post(`/api/reviews/${id}/docs`).set(B)).status, 404)
    assert.equal((await request(app).delete(`/api/reviews/${id}`).set(B)).status, 404)
    assert.equal((await request(app).get(`/api/reviews/${id}`).set(A)).status, 200)
  })
  it("Bob's list and stats do not include Alice's reviews", async () => {
    await aliceReview()
    const list = await request(app).get('/api/reviews').set(B)
    assert.equal(list.status, 200); assert.equal(list.body.total, 0)
    const stats = await request(app).get('/api/reviews/stats').set(B)
    assert.equal(stats.body.total, 0)
  })
  it('an id that is not a UUID is a plain 404', async () => {
    for (const id of ['abc', '1', '../../etc/passwd', "1' or '1'='1"]) {
      const res = await request(app).get(`/api/reviews/${encodeURIComponent(id)}`).set(A)
      assert.equal(res.status, 404)
    }
  })
})

describe('the review lifecycle', () => {
  it('create, list, open, delete, gone', async () => {
    const id = (await paste({ projectName: 'Life', language: 'python', code: 'def f(a):\n    return a\n' })).body.id
    const list = await request(app).get('/api/reviews').set(A)
    assert.equal(list.body.total, 1); assert.equal(list.body.items[0].id, id)
    assert.equal((await request(app).delete(`/api/reviews/${id}`).set(A)).status, 200)
    assert.equal((await request(app).get(`/api/reviews/${id}`).set(A)).status, 404)
    assert.equal(db.projects.length + db.reviews.length + db.review_findings.length, 0)
  })
})

describe('new languages through the API', () => {
  const post = (code, language) => request(app).post('/api/reviews').set(A).send({ code, language })
  for (const lang of ['typescript', 'java', 'c', 'cpp', 'csharp', 'go', 'php', 'rust']) {
    it(`accepts pasted ${lang}`, async () => {
      const res = await post('int x = 1;\n', lang)
      assert.equal(res.status, 201, JSON.stringify(res.body))
    })
  }
  it('upload picks the language from the new extensions', async () => {
    const send = async (names) => {
      const r = request(app).post('/api/reviews/upload').set(A)
      for (const n of names) r.attach('files', Buffer.from('int x = 1;\n'), n)
      return r
    }
    assert.equal((await send(['a.ts', 'B.java', 'c.c', 'd.cpp'])).status, 201)
    assert.equal((await send(['e.cs', 'f.go', 'g.php', 'h.rs'])).status, 201)
    assert.deepEqual(db.reviews.map((x) => x.language).sort(), ['c', 'cpp', 'csharp', 'go', 'java', 'php', 'rust', 'typescript'])
  })
})
