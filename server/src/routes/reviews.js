import { Router } from 'express'
import { supabase } from '../lib/supabase.js'
import { z } from 'zod'
import { reviewInput } from '../lib/schemas.js'
import { validateFiles } from '../lib/files.js'
import { handleUpload } from '../middleware/upload.js'
import { analyze, RANK } from '../analysis/index.js'

const router = Router()

// Stage 1 of the review: run the static tools and save their findings.
// If the analysis fails the review stays saved, and the report says so.
async function runStaticAnalysis({ id, code, language, fileName = null }) {
  try {
    const result = await analyze({ code, language })
    if (result.findings.length > 0) {
      const rows = result.findings.map((f) => ({
        review_id: id,
        source: f.source,
        severity: f.severity,
        issue: f.issue,
        explanation: f.explanation,
        suggested_fix: f.suggested_fix,
        file_name: fileName,
        line_number: f.line_number,
        rule: f.rule,
        category: f.category,
      }))
      const { error } = await supabase.from('review_findings').insert(rows)
      if (error) throw error
    }
    const { ran, skipped, total, truncated, bySeverity } = result
    await supabase.from('reviews').update({ metrics: { static: { ran, skipped, total, truncated, bySeverity } } }).eq('id', id)
  } catch (err) {
    console.error('Static analysis failed:', err)
    await supabase.from('reviews').update({ metrics: { static: { error: true } } }).eq('id', id)
  }
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Save pasted code as a new review
router.post('/', async (req, res) => {
  const parsed = reviewInput.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message })
  const { projectName, language, code } = parsed.data

  const { data: project, error: projectError } = await supabase
    .from('projects')
    .insert({ user_id: req.user.id, project_name: projectName || 'Untitled review' })
    .select('id')
    .single()
  if (projectError) return res.status(500).json({ error: 'Could not save project' })

  const { data: review, error: reviewError } = await supabase
    .from('reviews')
    .insert({ project_id: project.id, review_type: 'paste', language, source_code: code })
    .select('id')
    .single()
  if (reviewError) {
    await supabase.from('projects').delete().eq('id', project.id)
    return res.status(500).json({ error: 'Could not save review' })
  }

  await runStaticAnalysis({ id: review.id, code, language })
  res.status(201).json({ id: review.id })
})

// Save uploaded files: one project, one review per file
router.post('/upload', handleUpload, async (req, res) => {
  const name = z.string().trim().max(80).safeParse(req.body.projectName ?? '')
  if (!name.success) return res.status(400).json({ error: 'Project name is too long' })

  const result = validateFiles(req.files)
  if (result.error) return res.status(400).json({ error: result.error })

  const { data: project, error: projectError } = await supabase
    .from('projects')
    .insert({ user_id: req.user.id, project_name: name.data || 'Untitled review' })
    .select('id')
    .single()
  if (projectError) return res.status(500).json({ error: 'Could not save project' })

  const rows = result.files.map((f) => ({
    project_id: project.id,
    review_type: 'upload',
    language: f.language,
    source_code: f.code,
    file_name: f.file_name,
  }))
  const { data: reviews, error: reviewError } = await supabase.from('reviews').insert(rows).select('id')
  if (reviewError) {
    await supabase.from('projects').delete().eq('id', project.id)
    return res.status(500).json({ error: 'Could not save files' })
  }

  for (let i = 0; i < reviews.length; i++) {
    const f = result.files[i]
    await runStaticAnalysis({ id: reviews[i].id, code: f.code, language: f.language, fileName: f.file_name })
  }

  res.status(201).json({ id: reviews[0].id, ids: reviews.map((r) => r.id) })
})

// Read one review (only if it belongs to the logged-in user)
router.get('/:id', async (req, res) => {
  if (!UUID.test(req.params.id)) return res.status(404).json({ error: 'Review not found' })
  const { data, error } = await supabase
    .from('reviews')
    .select('id, language, source_code, file_name, project_id, created_at, metrics, projects!inner(project_name, user_id)')
    .eq('id', req.params.id)
    .eq('projects.user_id', req.user.id)
    .maybeSingle()
  if (error) return res.status(500).json({ error: 'Could not load review' })
  if (!data) return res.status(404).json({ error: 'Review not found' })
  const { data: siblings } = await supabase
    .from('reviews')
    .select('id, file_name')
    .eq('project_id', data.project_id)
    .order('created_at')
  const { data: findings } = await supabase
    .from('review_findings')
    .select('id, source, severity, issue, explanation, suggested_fix, file_name, line_number, rule, category')
    .eq('review_id', data.id)
  const sorted = (findings || []).sort(
    (a, b) => RANK[a.severity] - RANK[b.severity] || (a.line_number ?? 0) - (b.line_number ?? 0),
  )
  res.json({
    id: data.id,
    language: data.language,
    code: data.source_code,
    file_name: data.file_name,
    created_at: data.created_at,
    project_name: data.projects.project_name,
    files: siblings || [],
    static: data.metrics?.static || null,
    findings: sorted,
  })
})

export default router
