// A small in-memory stand-in for the parts of Supabase the server uses (for tests only)
export const db = { profiles: [], projects: [], reviews: [], review_findings: [] }
// Tokens the fake auth accepts: 'token-a' is user-a, 'token-b' is user-b. Anything else is rejected.
export const TOKENS = { 'token-a': { id: 'user-a', email: 'a@example.com' }, 'token-b': { id: 'user-b', email: 'b@example.com' } }
let n = 0
const uid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`
export const newId = uid
export const queryLog = []

const getCol = (row, col) => {
  if (col.includes('->>')) {
    const [base, key] = col.split('->>')
    return row[base]?.[key] ?? null
  }
  return row[col] ?? null
}
const likeToRegex = (pat) => new RegExp('^' + pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.') + '$', 'i')

function splitTop(str) {
  const parts = []; let depth = 0, quote = false, cur = ''
  for (const ch of str) {
    if (ch === '"') quote = !quote
    if (!quote && ch === '(') depth++
    if (!quote && ch === ')') depth--
    if (!quote && depth === 0 && ch === ',') { parts.push(cur); cur = '' } else cur += ch
  }
  parts.push(cur); return parts
}
function parseOr(str) {
  const preds = splitTop(str).map((clause) => {
    const i = clause.indexOf('.'); const col = clause.slice(0, i)
    const rest = clause.slice(i + 1); const j = rest.indexOf('.'); const op = rest.slice(0, j); let val = rest.slice(j + 1)
    if (op === 'in') { const list = val.slice(1, -1).split(','); return (row) => list.includes(String(getCol(row, col))) }
    if (val.startsWith('"') && val.endsWith('"')) val = val.slice(1, -1)
    if (op === 'ilike') { const re = likeToRegex(val); return (row) => re.test(String(getCol(row, col) ?? '')) }
    if (op === 'eq') return (row) => String(getCol(row, col)) === val
    throw new Error('fake: unsupported or() operator ' + op)
  })
  return (row) => preds.some((p) => p(row))
}

function builder(table) {
  const st = { op: 'select', filters: [], payload: null, single: null, orders: [], range: null, limit: null, count: null, head: false }
  const run = () => {
    queryLog.push({ table, op: st.op })
    if (st.op === 'insert') {
      const arr = (Array.isArray(st.payload) ? st.payload : [st.payload]).map((r) => ({ id: uid(), created_at: new Date().toISOString(), ...r }))
      db[table].push(...arr)
      return { data: st.single ? arr[0] : st.wantRows ? arr : null, error: null }
    }
    const matched = () => db[table].filter((row) => st.filters.every((f) => f(row)))
    if (st.op === 'update') { const rows = matched(); rows.forEach((r) => Object.assign(r, st.payload)); return { data: st.single ? (rows[0] ?? null) : null, error: null } }
    if (st.op === 'delete') {
      const del = new Set(matched())
      const ids = [...del].map((r) => r.id)
      db[table] = db[table].filter((r) => !del.has(r))
      // like the real foreign keys: deleting a parent deletes its children
      if (table === 'projects') { const rv = db.reviews.filter((r) => ids.includes(r.project_id)).map((r) => r.id); db.reviews = db.reviews.filter((r) => !ids.includes(r.project_id)); db.review_findings = db.review_findings.filter((f) => !rv.includes(f.review_id)) }
      if (table === 'reviews') db.review_findings = db.review_findings.filter((f) => !ids.includes(f.review_id))
      return { data: null, error: null }
    }
    let r = matched()
    const total = r.length
    if (st.head) return { data: null, count: st.count ? total : null, error: null }
    for (const o of [...st.orders].reverse()) {
      const nullsLast = o.nullsFirst === undefined ? o.ascending : !o.nullsFirst
      r = [...r].sort((a, b) => {
        const x = getCol(a, o.col), y = getCol(b, o.col)
        if (x === null || y === null) { if (x === y) return 0; return (x === null) === nullsLast ? 1 : -1 }
        const c = x < y ? -1 : x > y ? 1 : 0
        return o.ascending ? c : -c
      })
    }
    if (st.range) {
      if (st.count && st.range[0] >= total && total > 0) return { data: null, error: { code: 'PGRST103', message: 'Requested range not satisfiable' } }
      r = r.slice(st.range[0], st.range[1] + 1)
    }
    if (st.limit !== null) r = r.slice(0, st.limit)
    if (table === 'reviews') {
      r = r.map((x) => ({
        ...x,
        projects: db.projects.find((p) => p.id === x.project_id),
        ai_status: x.ai_extras?.status ?? null,
        docs_at: x.ai_extras?.docs?.generated_at ?? null,
        review_findings: db.review_findings.filter((f) => f.review_id === x.id).map((f) => ({ severity: f.severity })),
      }))
    }
    if (st.single) return { data: r[0] ?? null, error: null }
    return { data: r, error: null, ...(st.count ? { count: total } : {}) }
  }
  const b = {
    select(_cols, opts) { if (st.op === 'insert') st.wantRows = true; if (opts?.count) st.count = opts.count; if (opts?.head) st.head = true; return b },
    insert(p) { st.op = 'insert'; st.payload = p; return b },
    update(p) { st.op = 'update'; st.payload = p; return b },
    delete() { st.op = 'delete'; return b },
    eq(col, val) {
      if (col === 'projects.user_id') st.filters.push((row) => db.projects.find((p) => p.id === row.project_id)?.user_id === val)
      else st.filters.push((row) => getCol(row, col) === val)
      return b
    },
    in(col, vals) { st.filters.push((row) => vals.includes(row[col])); return b },
    gte(col, v) { st.filters.push((row) => getCol(row, col) !== null && getCol(row, col) >= v); return b },
    lte(col, v) { st.filters.push((row) => getCol(row, col) !== null && getCol(row, col) <= v); return b },
    ilike(col, pat) { const re = likeToRegex(pat); st.filters.push((row) => re.test(String(getCol(row, col) ?? ''))); return b },
    or(str) { st.filters.push(parseOr(str)); return b },
    order(col, opts = {}) { st.orders.push({ col, ascending: opts.ascending ?? true, nullsFirst: opts.nullsFirst }); return b },
    range(a, z) { st.range = [a, z]; return b },
    limit(k) { st.limit = k; return b },
    maybeSingle() { st.single = 'maybe'; return Promise.resolve(run()) },
    single() { st.single = 'one'; return Promise.resolve(run()) },
    then(res, rej) { return Promise.resolve(run()).then(res, rej) },
  }
  return b
}
export const supabase = {
  from: (t) => builder(t),
  auth: {
    async getUser(token) {
      const user = TOKENS[token]
      return user ? { data: { user }, error: null } : { data: { user: null }, error: { message: 'invalid token' } }
    },
  },
}
