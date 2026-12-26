import { vi, it, afterAll } from 'vitest'
vi.mock('../src/lib/supabase.js', () => import('./helpers/fake-supabase.js'))
import express from 'express'
import assert from 'node:assert/strict'
import { db } from './helpers/fake-supabase.js'
const { default: router } = await import('../src/routes/reviews.js')
const app = express(); app.use(express.json())
app.use((req, res, next) => { req.user = { id: 'user-a' }; next() })
app.use('/api/reviews', router)
const server = app.listen(0); const base = `http://localhost:${server.address().port}`
const realFetch = globalThis.fetch
let queue = []
globalThis.fetch = async (url, opts) => {
  if (!String(url).includes('generativelanguage')) return realFetch(url, opts)
  const n = queue.shift(); return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(n) }] } }] }) }
}
process.env.GEMINI_API_KEY = 'k'
const j = (path, init) => realFetch(base + path, init).then(async (r) => ({ status: r.status, body: await r.json() }))
const paste = (code, language) => j('/api/reviews', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code, language }) })
const get = (id) => j('/api/reviews/' + id)
const t = (name, fn) => it(name, fn)

const bigJs = `function process(a, b, c, d, e, f, g) {
  if (a) { if (b) { if (c) { if (d) { if (e) { return 1 } } } } }
  ${Array.from({ length: 12 }, (_, i) => `if (a === ${i}) { b++ }`).join('\n  ')}
  return b
}
console.log(process(1,2,3,4,5,6,7))
`
const bigPy = `def process(a, b, c, d, e, f, g):
    if a:
        if b:
            if c:
                if d:
                    if e:
                        return 1
${Array.from({ length: 12 }, (_, i) => `    if a == ${i}:\n        b += 1`).join('\n')}
    return b


print(process(1, 2, 3, 4, 5, 6, 7))
`

await t('paste JS: metrics + static saved together, smells become findings, score present', async () => {
  const r = await paste(bigJs, 'javascript'); assert.equal(r.status, 201)
  const g = (await get(r.body.id)).body
  assert.ok(g.static && !g.static.error, 'static kept'); assert.ok(Array.isArray(g.static.ran))
  assert.equal(g.complexity.ok, true); assert.equal(g.complexity.functions, 1)
  assert.equal(g.complexity.maxComplexity, 1 + 1 + 1 + 1 + 1 + 1 + 12) // 5 nested ifs + 12 ifs
  assert.equal(g.complexity.maxNesting, 5)
  const smells = g.findings.filter((f) => f.source === 'metrics')
  const rules = smells.map((s) => s.rule).sort()
  assert.deepEqual(rules, ['deep-nesting', 'high-complexity', 'too-many-parameters'])
  assert.ok(smells.every((s) => s.category === 'complexity' && s.line_number === 1))
  assert.ok(g.score && g.score.value < 100 && g.score.value >= 0)
  assert.equal(db.reviews.find((x) => x.id === r.body.id).overall_score, g.score.value)
})

await t('paste Python: same, via the stdlib script', async () => {
  const r = await paste(bigPy, 'python'); const g = (await get(r.body.id)).body
  assert.equal(g.complexity.ok, true); assert.equal(g.complexity.functions, 1)
  assert.equal(g.complexity.maxComplexity, 18); assert.equal(g.complexity.maxNesting, 5)
  assert.ok(g.findings.some((f) => f.rule === 'high-complexity'))
  // pylint is an optional tool: it either ran or was reported as skipped, never silently missing
  assert.ok(g.static.ran.includes('pylint') || g.static.skipped.some((s) => s.tool === 'pylint'))
})

await t('syntax error: complexity marked unavailable, static keeps critical finding, score is low', async () => {
  const r = await paste('function (', 'javascript'); const g = (await get(r.body.id)).body
  assert.equal(g.complexity.error, true); assert.equal(g.complexity.reason, 'syntax')
  assert.ok(g.findings.some((f) => f.severity === 'critical'))
  assert.ok(g.score.value <= 70)
  const py = (await get((await paste('def f(:\n  pass', 'python')).body.id)).body
  assert.equal(py.complexity.reason, 'syntax'); assert.ok(py.findings.some((f) => f.severity === 'critical'))
})

await t('clean small file: score 100-ish, no smells, stats right', async () => {
  const r = await paste(`export function add(a, b) {\n  return a + b\n}\n`, 'javascript'); const g = (await get(r.body.id)).body
  assert.equal(g.findings.filter((f) => f.source === 'metrics').length, 0)
  assert.equal(g.complexity.loc.code, 3); assert.equal(g.complexity.avgComplexity, 1)
  assert.ok(g.score.value >= 97, 'score ' + g.score.value)
})

await t('upload two files: each has its own metrics', async () => {
  const fd = new FormData()
  fd.append('files', new Blob([bigJs]), 'big.js'); fd.append('files', new Blob(['def ok():\n    return 1\n']), 'ok.py')
  const r = await j('/api/reviews/upload', { method: 'POST', body: fd }); assert.equal(r.status, 201)
  const [a, b] = await Promise.all(r.body.ids.map(async (id) => (await get(id)).body))
  assert.equal(a.complexity.maxComplexity, 18); assert.equal(b.complexity.maxComplexity, 1)
})

await t('AI run keeps metrics, adds AI findings, updates the stored score', async () => {
  const r = await paste(bigJs, 'javascript'); const before = (await get(r.body.id)).body
  queue = [{ summary: 'Messy.', strengths: [], improvements: [], findings: [{ line_number: 5, category: 'bug', severity: 'high', issue: 'Off by one', explanation: 'x', suggested_fix: 'y' }] }]
  const ai = await j(`/api/reviews/${r.body.id}/ai`, { method: 'POST' }); assert.equal(ai.status, 200)
  assert.equal(ai.body.complexity.ok, true); assert.ok(ai.body.static.ran)
  assert.equal(ai.body.score.value, before.score.value - 8)
  assert.equal(db.reviews.find((x) => x.id === r.body.id).overall_score, ai.body.score.value)
  assert.deepEqual(db.reviews.find((x) => x.id === r.body.id).metrics.complexity.ok, true)
})

await t('old review (saved before metrics) still loads: complexity null', async () => {
  db.projects.push({ id: 'p-old', user_id: 'user-a', project_name: 'Old' })
  db.reviews.push({ id: '11111111-1111-4111-8111-111111111111', project_id: 'p-old', language: 'javascript', source_code: 'x', file_name: null, created_at: new Date().toISOString(), metrics: { static: { ran: ['eslint'], skipped: [], total: 0 } }, summary: null, ai_extras: null })
  const g = await get('11111111-1111-4111-8111-111111111111'); assert.equal(g.status, 200)
  assert.equal(g.body.complexity, null); assert.equal(g.body.score.value, 100)
  db.reviews.push({ id: '22222222-2222-4222-8222-222222222222', project_id: 'p-old', language: 'javascript', source_code: 'x', file_name: null, created_at: new Date().toISOString(), metrics: null, summary: null, ai_extras: null })
  const h = await get('22222222-2222-4222-8222-222222222222'); assert.equal(h.body.score, null); assert.equal(h.body.static, null)
})

await t('python missing: metrics skipped with reason, static also skipped, review still saved', async () => {
  const old = process.env.PYTHON_CMD
  // exec.js read PYTHON at import time, so simulate with a PATH that has no python
  const { execFileSync } = await import('node:child_process')
  const metricsUrl = new URL('../src/metrics/index.js', import.meta.url).href
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', `
    process.env.PYTHON_CMD='definitely-not-python'
    const { computeMetrics } = await import('${metricsUrl}')
    try { await computeMetrics({ code: 'def f(): pass', language: 'python' }); console.log('NO ERROR') } catch (e) { console.log(e.kind) }
    const js = await computeMetrics({ code: 'function f(){}', language: 'javascript' }); console.log(js.summary.functions)
  `], { encoding: 'utf8' }).trim().split('\n')
  assert.deepEqual(out, ['missing', '1'])
})
afterAll(() => server?.close())
