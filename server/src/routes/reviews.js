import { Router } from 'express'
import { supabase } from '../lib/supabase.js'
import { z } from 'zod'
import { reviewInput } from '../lib/schemas.js'
import { validateFiles } from '../lib/files.js'
import { handleUpload } from '../middleware/upload.js'

const router = Router()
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

  res.status(201).json({ id: reviews[0].id, ids: reviews.map((r) => r.id) })
})

// Read one review (only if it belongs to the logged-in user)
router.get('/:id', async (req, res) => {
  if (!UUID.test(req.params.id)) return res.status(404).json({ error: 'Review not found' })
  const { data, error } = await supabase
    .from('reviews')
    .select('id, language, source_code, file_name, project_id, created_at, projects!inner(project_name, user_id)')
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
  res.json({
    id: data.id,
    language: data.language,
    code: data.source_code,
    file_name: data.file_name,
    created_at: data.created_at,
    project_name: data.projects.project_name,
    files: siblings || [],
  })
})

export default router
