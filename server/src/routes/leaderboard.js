import { Router } from 'express'
import { supabase } from '../lib/supabase.js'
import { buildLeaderboard, MIN_FOR_AVERAGE, MIN_FOR_IMPROVED } from '../lib/leaderboard.js'

const router = Router()

// Only people who switched "Show me on the leaderboard" on in their profile appear here.
// Only the display name and the numbers are returned, never an email address or any code.
router.get('/', async (req, res) => {
  try {
    const { data: people, error } = await supabase
      .from('profiles')
      .select('id, name')
      .eq('show_on_leaderboard', true)
      .limit(100)
    if (error) throw error
    const ids = (people || []).map((p) => p.id)
    // One small query per person (their newest 500 reviews). It keeps every request short, whatever the number of players.
    const perPerson = await Promise.all(
      ids.map(async (userId) => {
        const { data: rows, error: rErr } = await supabase
          .from('reviews')
          .select('overall_score, created_at, projects!inner(user_id)')
          .eq('projects.user_id', userId)
          .order('created_at', { ascending: false })
          .limit(500)
        if (rErr) throw rErr
        return (rows || []).map((r) => ({ user_id: userId, overall_score: r.overall_score, created_at: r.created_at }))
      }),
    )
    const reviews = perPerson.flat()
    const board = buildLeaderboard(people || [], reviews, req.user.id)
    res.json({ ...board, minForAverage: MIN_FOR_AVERAGE, minForImproved: MIN_FOR_IMPROVED, players: ids.length })
  } catch (err) {
    console.error('Leaderboard failed:', err)
    res.status(500).json({ error: 'Could not load the leaderboard' })
  }
})

export default router
