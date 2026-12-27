import { Router } from 'express'
import { supabase } from '../lib/supabase.js'
import { GRADE_RANGES, parseListQuery, shapeItem } from '../lib/history.js'

const router = Router()
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Columns for one list row. ai_extras has big documentation text in it, so only small parts are selected.
const LIST_COLUMNS =
  'id, language, file_name, overall_score, summary, created_at, ai_status:ai_extras->>status, docs_at:ai_extras->docs->>generated_at, projects!inner(project_name, user_id), review_findings(severity)'

// The filters shared by the "how many" query and the "get this page" query
function applyFilters(query, f, userId, projectIds) {
  query = query.eq('projects.user_id', userId)
  if (f.language !== 'all') query = query.eq('language', f.language)
  if (f.grade !== 'all') {
    const [min, max] = GRADE_RANGES[f.grade]
    query = query.gte('overall_score', min).lte('overall_score', max)
  }
  if (f.ai === 'yes') query = query.eq('ai_extras->>status', 'done')
  if (f.q) {
    // q only holds letters, numbers, . _ - and spaces, so it is safe inside the quotes
    const clauses = [`file_name.ilike."%${f.q}%"`, `summary.ilike."%${f.q}%"`]
    if (projectIds.length > 0) clauses.push(`project_id.in.(${projectIds.join(',')})`)
    query = query.or(clauses.join(','))
  }
  return query
}

function applySort(query, sort) {
  if (sort === 'oldest') query = query.order('created_at', { ascending: true })
  else if (sort === 'score_high' || sort === 'score_low') {
    query = query
      .order('overall_score', { ascending: sort === 'score_low', nullsFirst: false })
      .order('created_at', { ascending: false })
  } else query = query.order('created_at', { ascending: false })
  return query.order('id') // a stable order, so pages never repeat or skip a row
}

// List the logged-in user's reviews: search, filters, sort and pages
router.get('/', async (req, res) => {
  const f = parseListQuery(req.query)
  const userId = req.user.id
  try {
    // Reviews also match when their project name matches (the name lives in the projects table)
    let projectIds = []
    if (f.q) {
      const { data, error } = await supabase
        .from('projects')
        .select('id')
        .eq('user_id', userId)
        .ilike('project_name', `%${f.q}%`)
        .limit(50)
      if (error) throw error
      projectIds = (data || []).map((p) => p.id)
    }

    // First count, so a page number that is too high can be corrected
    const counted = await applyFilters(
      supabase.from('reviews').select('id, projects!inner(user_id)', { count: 'exact', head: true }),
      f, userId, projectIds,
    )
    if (counted.error) throw counted.error
    const total = counted.count || 0
    const totalPages = Math.max(1, Math.ceil(total / f.pageSize))
    const page = Math.min(f.page, totalPages)
    if (total === 0) return res.json({ items: [], total: 0, page: 1, pageSize: f.pageSize, totalPages: 1 })

    const from = (page - 1) * f.pageSize
    const { data, error } = await applySort(
      applyFilters(supabase.from('reviews').select(LIST_COLUMNS), f, userId, projectIds),
      f.sort,
    ).range(from, from + f.pageSize - 1)
    if (error) throw error

    res.json({ items: (data || []).map(shapeItem), total, page, pageSize: f.pageSize, totalPages })
  } catch (err) {
    console.error('List reviews failed:', err)
    res.status(500).json({ error: 'Could not load your reviews' })
  }
})

// Numbers and chart data for the top of the dashboard
router.get('/stats', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('reviews')
      .select('overall_score, created_at, ai_status:ai_extras->>status, projects!inner(user_id)')
      .eq('projects.user_id', req.user.id)
      .limit(1000) // plenty for one student's history
    if (error) throw error
    const rows = data || []
    const scored = rows.filter((r) => typeof r.overall_score === 'number')
    const scores = scored.map((r) => r.overall_score)

    // Score trend: the last 20 scored reviews, oldest first
    const trend = [...scored]
      .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
      .slice(-20)
      .map((r) => ({ date: r.created_at, score: r.overall_score }))

    // Findings by severity, counted over the 50 newest reviews (keeps the answer small)
    const recent = await supabase
      .from('reviews')
      .select('created_at, review_findings(severity), projects!inner(user_id)')
      .eq('projects.user_id', req.user.id)
      .order('created_at', { ascending: false })
      .limit(50)
    if (recent.error) throw recent.error
    const severity = { critical: 0, high: 0, medium: 0, low: 0 }
    for (const r of recent.data || []) {
      for (const f of r.review_findings || []) if (f.severity in severity) severity[f.severity] += 1
    }

    res.json({
      total: rows.length,
      average_score: scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : null,
      ai_reviewed: rows.filter((r) => r.ai_status === 'done').length,
      trend,
      severity,
    })
  } catch (err) {
    console.error('Stats failed:', err)
    res.status(500).json({ error: 'Could not load your numbers' })
  }
})

// Delete one review. Its findings go with it. A project left with no reviews is removed too.
router.delete('/:id', async (req, res) => {
  const { id } = req.params
  if (!UUID.test(id)) return res.status(404).json({ error: 'Review not found' })
  try {
    const { data: row, error } = await supabase
      .from('reviews')
      .select('id, project_id, projects!inner(user_id)')
      .eq('id', id)
      .eq('projects.user_id', req.user.id)
      .maybeSingle()
    if (error) throw error
    if (!row) return res.status(404).json({ error: 'Review not found' })

    await supabase.from('review_findings').delete().eq('review_id', id)
    const { error: delError } = await supabase.from('reviews').delete().eq('id', id)
    if (delError) throw delError

    const { count } = await supabase
      .from('reviews')
      .select('id', { count: 'exact', head: true })
      .eq('project_id', row.project_id)
    if (count === 0) await supabase.from('projects').delete().eq('id', row.project_id).eq('user_id', req.user.id)

    res.json({ ok: true })
  } catch (err) {
    console.error('Delete review failed:', err)
    res.status(500).json({ error: 'Could not delete the review' })
  }
})

export default router
