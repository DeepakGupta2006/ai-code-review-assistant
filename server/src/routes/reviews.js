import { Router } from 'express'
import { supabase } from '../lib/supabase.js'
import { z } from 'zod'
import { reviewInput } from '../lib/schemas.js'
import { validateFiles } from '../lib/files.js'
import { handleUpload } from '../middleware/upload.js'
import { analyze, RANK } from '../analysis/index.js'
import { runAiReview } from '../ai/review.js'
import { generateDocs } from '../ai/docs.js'
import { AiError, statusFor } from '../ai/errors.js'
import { computeMetrics } from '../metrics/index.js'
import { computeScore } from '../lib/score.js'
import history from './history.js'
import { notifyReviews } from '../lib/notify.js'
import { aiLimiter, createLimiter } from '../middleware/limits.js'

const router = Router()

// History list, stats and delete. This goes first so /stats is not read as an :id
router.use(history)

const toRow = (id, fileName) => (f) => ({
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
})

// Stage 1 of the review: measure the code, run the static tools, and save everything.
// Metrics and static results are saved together in `metrics`, so one never overwrites the other.
// If a part fails the review stays saved, and the report says which part failed.
async function runStaticAnalysis({ id, code, language, fileName = null }) {
  let complexity = { error: true }
  let smells = []
  try {
    const m = await computeMetrics({ code, language })
    complexity = m.summary
    smells = m.smells
  } catch (err) {
    // A syntax error is already reported by the static tools, so it is not logged as a crash
    if (err.reason !== 'syntax' && !/Unexpected token|Unterminated|Unexpected character|Parsing error/i.test(err.message)) {
      console.error('Metrics failed:', err)
    }
    complexity = { error: true, reason: err.kind === 'missing' ? 'missing' : 'syntax' }
  }

  let info
  let findings = []
  try {
    const result = await analyze({ code, language })
    findings = result.findings
    const { ran, skipped, total, truncated, bySeverity } = result
    info = { ran, skipped, total, truncated, bySeverity }
  } catch (err) {
    console.error('Static analysis failed:', err)
    info = { error: true }
  }

  try {
    const all = [...findings, ...smells]
    if (all.length > 0) {
      const { error } = await supabase.from('review_findings').insert(all.map(toRow(id, fileName)))
      if (error) throw error
    }
    const overall_score = info.error ? null : computeScore(all).value
    await supabase.from('reviews').update({ metrics: { static: info, complexity }, overall_score }).eq('id', id)
  } catch (err) {
    console.error('Saving analysis failed:', err)
    await supabase.from('reviews').update({ metrics: { static: { error: true }, complexity } }).eq('id', id)
  }
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Save pasted code as a new review
router.post('/', createLimiter, async (req, res) => {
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
  notifyReviews(req.user.id, [review.id], 'static') // optional email, never waited for
})

// Save uploaded files: one project, one review per file
router.post('/upload', createLimiter, handleUpload, async (req, res) => {
  const name = z.string().trim().max(80).safeParse(req.body?.projectName ?? '')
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
  notifyReviews(req.user.id, reviews.map((r) => r.id), 'static') // one email for the whole upload
})

// Load one review, only if it belongs to this user. Returns null if not found.
async function loadReview(id, userId) {
  const { data, error } = await supabase
    .from('reviews')
    .select('id, language, source_code, file_name, project_id, created_at, metrics, summary, ai_extras, projects!inner(project_name, user_id)')
    .eq('id', id)
    .eq('projects.user_id', userId)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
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
  // ai_extras holds the AI review and the generated docs side by side
  const { docs, ...aiRest } = data.ai_extras || {}
  const ai = aiRest.status ? { ...aiRest, summary: data.summary } : null
  const staticOk = data.metrics?.static && !data.metrics.static.error
  return {
    id: data.id,
    language: data.language,
    code: data.source_code,
    file_name: data.file_name,
    created_at: data.created_at,
    project_name: data.projects.project_name,
    files: siblings || [],
    static: data.metrics?.static || null,
    complexity: data.metrics?.complexity || null,
    score: staticOk ? computeScore(sorted) : null,
    ai,
    docs: docs?.markdown ? docs : null,
    findings: sorted,
  }
}

// Read one review (only if it belongs to the logged-in user)
router.get('/:id', async (req, res) => {
  if (!UUID.test(req.params.id)) return res.status(404).json({ error: 'Review not found' })
  try {
    const review = await loadReview(req.params.id, req.user.id)
    if (!review) return res.status(404).json({ error: 'Review not found' })
    res.json(review)
  } catch (err) {
    console.error('Load review failed:', err)
    res.status(500).json({ error: 'Could not load review' })
  }
})

// Stage 2: run the AI review for one saved review.
// One AI request (review or docs) per user at a time, so nobody can use up the free quota by accident.
const running = new Set()
const BUSY = 'An AI request is already running. Please wait for it to finish.'

router.post('/:id/ai', aiLimiter, async (req, res) => {
  const { id } = req.params
  if (!UUID.test(id)) return res.status(404).json({ error: 'Review not found' })
  if (running.has(req.user.id)) {
    return res.status(429).json({ error: BUSY })
  }
  running.add(req.user.id)
  try {
    const review = await loadReview(id, req.user.id)
    if (!review) return res.status(404).json({ error: 'Review not found' })

    const staticFindings = review.findings.filter((f) => f.source !== 'ai')
    const oldAiIds = review.findings.filter((f) => f.source === 'ai').map((f) => f.id)

    let result
    try {
      result = await runAiReview({ code: review.code, language: review.language, staticFindings })
    } catch (err) {
      if (!(err instanceof AiError)) throw err
      // Keep an earlier good AI result. Only record the failure when there is nothing to lose.
      if (review.ai?.status !== 'done') {
        await supabase
          .from('reviews')
          .update({
            ai_extras: { ...(review.docs ? { docs: review.docs } : {}), status: 'failed', error: err.message, ran_at: new Date().toISOString() },
          })
          .eq('id', id)
      }
      return res.status(statusFor(err)).json({ error: err.message })
    }

    // Save the new findings first, then remove the old AI ones
    if (result.findings.length > 0) {
      const rows = result.findings.map((f) => ({
        review_id: id,
        source: 'ai',
        severity: f.severity,
        issue: f.issue,
        explanation: f.explanation,
        suggested_fix: f.suggested_fix,
        file_name: review.file_name,
        line_number: f.line_number,
        rule: null,
        category: f.category,
      }))
      const { error } = await supabase.from('review_findings').insert(rows)
      if (error) throw error
    }
    if (oldAiIds.length > 0) await supabase.from('review_findings').delete().in('id', oldAiIds)

    const { error: updateError } = await supabase
      .from('reviews')
      .update({
        summary: result.summary,
        ai_extras: {
          status: 'done',
          model: result.model,
          ran_at: new Date().toISOString(),
          strengths: result.strengths,
          improvements: result.improvements,
          refactors: result.refactors,
          ...(review.docs ? { docs: review.docs } : {}),
        },
      })
      .eq('id', id)
    if (updateError) throw updateError

    // The score includes the AI findings, so save the new value for the history list
    const fresh = await loadReview(id, req.user.id)
    if (fresh?.score) await supabase.from('reviews').update({ overall_score: fresh.score.value }).eq('id', id)
    res.json(fresh)
    notifyReviews(req.user.id, [id], 'ai')
  } catch (err) {
    console.error('AI review failed:', err)
    res.status(500).json({ error: 'Could not save the AI review' })
  } finally {
    running.delete(req.user.id)
  }
})

// Generate documentation (Markdown) for one saved review
router.post('/:id/docs', aiLimiter, async (req, res) => {
  const { id } = req.params
  if (!UUID.test(id)) return res.status(404).json({ error: 'Review not found' })
  if (running.has(req.user.id)) return res.status(429).json({ error: BUSY })
  running.add(req.user.id)
  try {
    const review = await loadReview(id, req.user.id)
    if (!review) return res.status(404).json({ error: 'Review not found' })

    let result
    try {
      result = await generateDocs({ code: review.code, language: review.language, fileName: review.file_name })
    } catch (err) {
      if (!(err instanceof AiError)) throw err
      return res.status(statusFor(err)).json({ error: err.message })
    }

    // Keep the AI review part of ai_extras exactly as it was
    const { data: row } = await supabase.from('reviews').select('ai_extras').eq('id', id).single()
    const docs = { markdown: result.markdown, model: result.model, generated_at: new Date().toISOString() }
    const { error } = await supabase
      .from('reviews')
      .update({ ai_extras: { ...(row?.ai_extras || {}), docs } })
      .eq('id', id)
    if (error) throw error

    res.json(await loadReview(id, req.user.id))
  } catch (err) {
    console.error('Docs generation failed:', err)
    res.status(500).json({ error: 'Could not save the documentation' })
  } finally {
    running.delete(req.user.id)
  }
})

export default router
