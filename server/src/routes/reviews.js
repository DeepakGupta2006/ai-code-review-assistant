import { Router } from 'express'
import { supabase } from '../lib/supabase.js'
import { reviewInput } from '../lib/schemas.js'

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

// Read one review (only if it belongs to the logged-in user)
router.get('/:id', async (req, res) => {
  if (!UUID.test(req.params.id)) return res.status(404).json({ error: 'Review not found' })
  const { data, error } = await supabase
    .from('reviews')
    .select('id, language, source_code, created_at, projects!inner(project_name, user_id)')
    .eq('id', req.params.id)
    .eq('projects.user_id', req.user.id)
    .maybeSingle()
  if (error) return res.status(500).json({ error: 'Could not load review' })
  if (!data) return res.status(404).json({ error: 'Review not found' })
  res.json({
    id: data.id,
    language: data.language,
    code: data.source_code,
    created_at: data.created_at,
    project_name: data.projects.project_name,
  })
})

export default router
