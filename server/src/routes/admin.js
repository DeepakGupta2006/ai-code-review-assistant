import { Router } from 'express'
import { supabase } from '../lib/supabase.js'
import { buildAdminStats } from '../lib/adminStats.js'

const router = Router()

// Usage numbers for the whole app. Only counts and account details, never anyone's code.
router.get('/overview', async (req, res) => {
  try {
    const [profiles, projects, reviews, findings] = await Promise.all([
      supabase.from('profiles').select('id, name, email, created_at, is_admin, show_on_leaderboard').order('created_at', { ascending: false }).limit(2000),
      supabase.from('projects').select('id, user_id').limit(20000),
      supabase
        .from('reviews')
        .select('project_id, language, overall_score, created_at, ai_status:ai_extras->>status, docs_at:ai_extras->docs->>generated_at')
        .order('created_at', { ascending: false })
        .limit(20000),
      supabase.from('review_findings').select('severity').limit(50000),
    ])
    for (const r of [profiles, projects, reviews, findings]) if (r.error) throw r.error
    res.json(
      buildAdminStats({ profiles: profiles.data || [], projects: projects.data || [], reviews: reviews.data || [], findings: findings.data || [] }),
    )
  } catch (err) {
    console.error('Admin overview failed:', err)
    res.status(500).json({ error: 'Could not load the admin numbers' })
  }
})

export default router
