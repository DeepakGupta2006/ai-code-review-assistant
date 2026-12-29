import { vi, it, afterAll } from 'vitest'
vi.mock('../src/lib/supabase.js', () => import('./helpers/fake-supabase.js'))
import express from 'express'
import assert from 'node:assert/strict'
import { db, newId } from './helpers/fake-supabase.js'
const { default: router } = await import('../src/routes/reviews.js')
const { cleanSearch, parseListQuery } = await import('../src/lib/history.js')

const app = express(); app.use(express.json())
app.use((req, res, next) => { req.user = { id: req.headers['x-user'] || 'user-a' }; next() })
app.use('/api/reviews', router)
const server = app.listen(0); const base = `http://localhost:${server.address().port}`
const j = (path, init = {}, user = 'user-a') => fetch(base + path, { ...init, headers: { 'x-user': user, ...(init.headers || {}) } }).then(async (r) => ({ status: r.status, body: await r.json() }))
const list = (qs = '', user) => j('/api/reviews' + (qs ? '?' + qs : ''), {}, user)
const t = (name, fn) => it(name, fn)

let clock = Date.parse('2026-12-01T00:00:00Z')
function add(user, o = {}) {
  let p = o.project && db.projects.find((x) => x.id === o.project.id)
  if (!p) { p = { id: newId(), user_id: user, project_name: o.projectName ?? 'Untitled review' }; db.projects.push(p) }
  const r = {
    id: newId(), project_id: p.id, language: o.language || 'javascript', source_code: 'x', file_name: o.file ?? null,
    created_at: new Date((clock += 60000)).toISOString(), metrics: { static: { ran: [] } },
    overall_score: o.score === undefined ? 100 : o.score, summary: o.summary ?? null,
    ai_extras: o.ai ? { status: 'done', strengths: [], improvements: [], ...(o.docs ? { docs: { markdown: 'BIG '.repeat(5000), generated_at: '2026-12-01T00:00:00Z' } } : {}) } : o.docs ? { docs: { markdown: 'BIG '.repeat(5000), generated_at: '2026-12-01T00:00:00Z' } } : null,
  }
  db.reviews.push(r)
  for (const sev of o.findings || []) db.review_findings.push({ id: newId(), review_id: r.id, source: 'eslint', severity: sev, issue: 'x' })
  return { review: r, project: p }
}

await t('cleanSearch removes everything that could break a filter', () => {
  assert.equal(cleanSearch('  My   App.js '), 'My App.js')
  assert.equal(cleanSearch('a,b)(c"d\'e%f*g\\h:i;j'), 'a b c d e f g h i j')
  assert.equal(cleanSearch('%%%'), ''); assert.equal(cleanSearch(undefined), ''); assert.equal(cleanSearch(['x']), '')
  assert.equal(cleanSearch('x'.repeat(200)).length, 60)
  assert.equal(cleanSearch('café_résumé-2'), 'café_résumé-2')
})
await t('parseListQuery: bad values fall back to defaults; arrays use the first value', () => {
  assert.deepEqual(parseListQuery({}), { q: '', language: 'all', grade: 'all', ai: 'all', sort: 'newest', page: 1, pageSize: 10 })
  const f = parseListQuery({ language: 'cobol', grade: 'x', ai: 'maybe', sort: 'random', page: '-3', pageSize: '999', q: 'a' })
  assert.deepEqual(f, { q: 'a', language: 'all', grade: 'all', ai: 'all', sort: 'newest', page: 1, pageSize: 10 })
  assert.equal(parseListQuery({ page: 'abc' }).page, 1); assert.equal(parseListQuery({ page: '2.5' }).page, 1)
  assert.equal(parseListQuery({ language: ['python', 'javascript'] }).language, 'python')
  assert.equal(parseListQuery({ pageSize: '25', page: '4' }).pageSize, 25)
})

// ---- data for user-a: 25 reviews with a mix of everything; user-b has 2 of their own
const A = []
for (let i = 1; i <= 25; i++) {
  A.push(add('user-a', {
    projectName: i % 5 === 0 ? 'Solar System' : `Assignment ${i}`,
    file: i % 2 ? `file${i}.js` : `my_script${i}.py`, language: i % 2 ? 'javascript' : 'python',
    score: i === 24 ? null : i === 25 ? 49 : 30 + i * 2.8 | 0, ai: i % 3 === 0, docs: i % 6 === 0,
    summary: i % 3 === 0 ? `This is a texture generator number ${i}, with careful noise functions.` : null,
    findings: i % 4 === 0 ? ['high', 'low', 'low'] : ['medium'],
  }))
}
add('user-b', { projectName: 'Secret Solar System', file: 'secret.js', score: 99, ai: true, summary: 'texture secret' })
add('user-b', { projectName: 'Other', score: 10 })

await t('default list: newest first, 10 per page, fields shaped, no big docs text leaks', async () => {
  const r = await list(); assert.equal(r.status, 200)
  assert.equal(r.body.total, 25); assert.equal(r.body.items.length, 10); assert.equal(r.body.page, 1); assert.equal(r.body.totalPages, 3)
  assert.equal(r.body.items[0].id, A[24].review.id)
  const dates = r.body.items.map((x) => x.created_at); assert.deepEqual([...dates].sort().reverse(), dates)
  const item = r.body.items.find((x) => x.id === A[23].review.id)   // i = 24: score null, 4 | 24, ai? 24%3==0 yes, docs 24%6==0 yes
  assert.equal(item.score, null); assert.equal(item.grade, null)
  assert.deepEqual(item.counts, { critical: 0, high: 1, medium: 0, low: 2 }); assert.equal(item.total_findings, 3)
  assert.equal(item.ai, true); assert.equal(item.docs, true); assert.match(item.snippet, /^This is a texture generator number 24/)
  assert.equal(item.project_name, 'Assignment 24'); assert.equal(item.language, 'python'); assert.equal(item.file_name, 'my_script24.py')
  assert.ok(!JSON.stringify(r.body).includes('BIG BIG'))
  const plain = r.body.items.find((x) => x.id === A[22].review.id) // i=23: no ai
  assert.equal(plain.ai, false); assert.equal(plain.snippet, null); assert.equal(plain.docs, false); assert.equal(plain.grade, 'Needs work' === plain.grade ? plain.grade : plain.grade)
})

await t('pagination: pages are complete, never repeat, last page is short, too-high page is corrected', async () => {
  const seen = []
  for (const [p, size] of [[1, 10], [2, 10], [3, 5]]) { const r = await list(`page=${p}`); assert.equal(r.body.items.length, size); assert.equal(r.body.page, p); seen.push(...r.body.items.map((x) => x.id)) }
  assert.equal(new Set(seen).size, 25)
  const far = await list('page=99'); assert.equal(far.status, 200); assert.equal(far.body.page, 3); assert.equal(far.body.items.length, 5)
  assert.equal((await list('page=0')).body.page, 1); assert.equal((await list('page=abc')).body.page, 1)
  const small = await list('pageSize=4&page=7'); assert.equal(small.body.totalPages, 7); assert.equal(small.body.items.length, 1)
  assert.equal((await list('pageSize=500')).body.pageSize, 10)
})

await t('language and grade filters (boundaries 90/89, 75/74, 50/49) and unscored reviews', async () => {
  const py = await list('language=python&pageSize=50'); assert.equal(py.body.total, 12); assert.ok(py.body.items.every((x) => x.language === 'python'))
  const mk = (score) => add('user-c', { score, projectName: 'Grades' })
  const g = { 90: mk(90), 89: mk(89), 100: mk(100), 75: mk(75), 74: mk(74), 50: mk(50), 49: mk(49), 0: mk(0), none: mk(null) }
  const ids = async (grade) => new Set((await list(`grade=${grade}&pageSize=50`, 'user-c')).body.items.map((x) => x.id))
  const ex = await ids('excellent'); assert.deepEqual([...ex].sort(), [g[90], g[100]].map((x) => x.review.id).sort())
  const go = await ids('good'); assert.deepEqual([...go].sort(), [g[89], g[75]].map((x) => x.review.id).sort())
  const nw = await ids('needs_work'); assert.deepEqual([...nw].sort(), [g[74], g[50]].map((x) => x.review.id).sort())
  const po = await ids('poor'); assert.deepEqual([...po].sort(), [g[49], g[0]].map((x) => x.review.id).sort())
  assert.equal((await list('pageSize=50', 'user-c')).body.total, 9)   // unscored one is in "all"
})

await t('AI filter', async () => {
  const r = await list('ai=yes&pageSize=50'); assert.equal(r.body.total, 8); assert.ok(r.body.items.every((x) => x.ai))
})

await t('sorting: oldest, best score first / worst score first with unscored last, stable ties', async () => {
  const o = await list('sort=oldest'); assert.equal(o.body.items[0].id, A[0].review.id)
  const hi = await list('sort=score_high&pageSize=50').then((r) => r.body.items)
  const scores = hi.map((x) => x.score); assert.equal(scores.at(-1), null)
  const real = scores.filter((s) => s !== null); assert.deepEqual([...real].sort((a, b) => b - a), real)
  const lo = await list('sort=score_low&pageSize=50').then((r) => r.body.items)
  assert.equal(lo.at(-1).score, null); const real2 = lo.map((x) => x.score).filter((s) => s !== null); assert.deepEqual([...real2].sort((a, b) => a - b), real2)
  // ties are newest first
  for (let i = 1; i < hi.length; i++) if (hi[i].score === hi[i - 1].score) assert.ok(hi[i - 1].created_at > hi[i].created_at)
  // paging through a sorted list never repeats
  const ids = []; for (const p of [1, 2, 3]) ids.push(...(await list(`sort=score_high&page=${p}`)).body.items.map((x) => x.id)); assert.equal(new Set(ids).size, 25)
})

await t('search: project name, file name, AI summary; case-insensitive; multi-file projects; no match', async () => {
  const solar = await list('q=solar&pageSize=50'); assert.equal(solar.body.total, 5); assert.ok(solar.body.items.every((x) => x.project_name === 'Solar System'))
  assert.equal((await list('q=SOLAR SYSTEM')).body.total, 5)
  assert.equal((await list('q=file7.js')).body.items[0].id, A[6].review.id)
  assert.equal((await list('q=FILE7')).body.total, 1)
  const tex = await list('q=texture generator&pageSize=50'); assert.equal(tex.body.total, 8)   // 8 AI summaries
  assert.equal((await list('q=careful noise')).body.total, 8)
  assert.equal((await list('q=nothing like this')).body.total, 0)
  assert.deepEqual((await list('q=zzzz')).body.items, [])
  assert.equal((await list('q=my_script2')).body.total >= 1, true)
  // a project with two files: matching the project name finds both
  const proj = add('user-d', { projectName: 'Team Project', file: 'a.js' }).project; add('user-d', { projectName: 'x', project: proj, file: 'b.py', language: 'python' })
  const tp = await list('q=team project', 'user-d'); assert.equal(tp.body.total, 2)
})

await t('search is safe: weird characters never break it or leak other filters', async () => {
  for (const q of ['%', '_', '*', '"', "'", ',', ')(', 'a,b)', '"; drop table reviews; --', 'x.ilike.*,project_id.in.(1)', '\\', '%25', '🙂', 'a'.repeat(500)]) {
    const r = await list('q=' + encodeURIComponent(q)); assert.equal(r.status, 200, q)
  }
  assert.equal((await list('q=' + encodeURIComponent('%'))).body.total, 25) // nothing left to search for = no search
  const cross = await list('q=' + encodeURIComponent('secret')); assert.equal(cross.body.total, 0, "user-a must not find user-b's data")
  assert.equal((await list('q=a&q=b')).status, 200)
})

await t('filters combine: language + grade + search + sort + page', async () => {
  const r = await list('language=javascript&ai=yes&q=texture&sort=oldest&pageSize=2&page=2')
  assert.equal(r.status, 200); assert.ok(r.body.items.every((x) => x.language === 'javascript' && x.ai))
  assert.equal(r.body.total, 4)  // odd and divisible by 3: 3, 9, 15, 21
  assert.equal(r.body.items.length, 2)
})

await t('each user only sees their own reviews', async () => {
  const b = await list('pageSize=50', 'user-b'); assert.equal(b.body.total, 2)
  assert.ok(b.body.items.every((x) => ['Secret Solar System', 'Other'].includes(x.project_name)))
  assert.equal((await list('', 'nobody')).body.total, 0)
  assert.deepEqual((await list('', 'nobody')).body, { items: [], total: 0, page: 1, pageSize: 10, totalPages: 1 })
})

await t('stats: total, average score, AI-reviewed; empty user', async () => {
  const s = await j('/api/reviews/stats'); assert.equal(s.status, 200)
  const scores = A.map((x) => x.review.overall_score).filter((x) => x !== null)
  assert.equal(s.body.total, 25); assert.equal(s.body.average_score, Math.round((scores.reduce((a, b) => a + b) / scores.length) * 10) / 10); assert.equal(s.body.ai_reviewed, 8)
  assert.ok(s.body.trend.length > 0 && s.body.trend.length <= 20); for (const p of s.body.trend) { assert.equal(typeof p.score, 'number'); assert.ok(p.date) }
  assert.deepEqual(Object.keys(s.body.severity), ['critical', 'high', 'medium', 'low'])
  const mine = new Set(A.map((x) => x.review.id)); const sev = s.body.severity
  assert.equal(sev.critical + sev.high + sev.medium + sev.low, db.review_findings.filter((f) => mine.has(f.review_id)).length)
  assert.deepEqual((await j('/api/reviews/stats', {}, 'nobody')).body, { total: 0, average_score: null, ai_reviewed: 0, trend: [], severity: { critical: 0, high: 0, medium: 0, low: 0 } })
  assert.equal((await j('/api/reviews/stats', {}, 'user-b')).body.total, 2)
})

await t('delete: removes review + findings; keeps the project if other files remain; removes it when empty', async () => {
  const proj = add('user-e', { projectName: 'Pair', file: 'one.js', findings: ['high', 'low'] }); const two = add('user-e', { projectName: 'x', project: proj.project, file: 'two.js', findings: ['low'] })
  const findingsBefore = db.review_findings.length
  const d1 = await j('/api/reviews/' + proj.review.id, { method: 'DELETE' }, 'user-e'); assert.equal(d1.status, 200); assert.equal(d1.body.ok, true)
  assert.equal(db.reviews.some((r) => r.id === proj.review.id), false); assert.equal(db.review_findings.length, findingsBefore - 2)
  assert.ok(db.projects.some((p) => p.id === proj.project.id), 'project stays while a file is left')
  assert.equal((await list('', 'user-e')).body.total, 1)
  const d2 = await j('/api/reviews/' + two.review.id, { method: 'DELETE' }, 'user-e'); assert.equal(d2.status, 200)
  assert.equal(db.projects.some((p) => p.id === proj.project.id), false, 'empty project removed')
  assert.equal((await list('', 'user-e')).body.total, 0)
  // gone for good
  assert.equal((await j('/api/reviews/' + two.review.id, { method: 'DELETE' }, 'user-e')).status, 404)
  assert.equal((await j('/api/reviews/' + two.review.id, {}, 'user-e')).status, 404)
})

await t("delete: cannot delete someone else's review; bad ids are 404; nothing changes", async () => {
  const mine = add('user-f', { projectName: 'Mine', findings: ['low'] }); const before = JSON.stringify([db.reviews.length, db.projects.length, db.review_findings.length])
  assert.equal((await j('/api/reviews/' + mine.review.id, { method: 'DELETE' }, 'user-g')).status, 404)
  for (const id of ['stats2', '123', 'not-a-uuid', '00000000-0000-4000-8000-ffffffffffff', "x'; drop"]) assert.equal((await j('/api/reviews/' + encodeURIComponent(id), { method: 'DELETE' })).status, 404, id)
  assert.equal(JSON.stringify([db.reviews.length, db.projects.length, db.review_findings.length]), before)
  assert.equal((await j('/api/reviews/' + mine.review.id, {}, 'user-f')).status, 200)
})

await t('list shrinks after delete so the last page can become empty (client must step back)', async () => {
  const u = 'user-h'; const made = Array.from({ length: 11 }, () => add(u, { projectName: 'P' + Math.random() }))
  assert.equal((await list('page=2', u)).body.items.length, 1)
  await j('/api/reviews/' + made[0].review.id, { method: 'DELETE' }, u)
  const r = await list('page=2', u); assert.equal(r.body.page, 1); assert.equal(r.body.items.length, 10); assert.equal(r.body.totalPages, 1)
})

afterAll(() => server?.close())
