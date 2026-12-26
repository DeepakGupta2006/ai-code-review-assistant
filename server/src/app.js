import express from 'express'
import cors from 'cors'
import { supabase } from './lib/supabase.js'
import { requireAuth } from './middleware/auth.js'
import reviews from './routes/reviews.js'
import { apiLimiter } from './middleware/limits.js'

const app = express()
// Render and Vercel sit behind a proxy. This makes req.ip the real visitor, so the rate limits count the right person.
app.set('trust proxy', 1)
app.use(cors())
app.use(express.json({ limit: '1mb' }))

app.get('/health', (req, res) => res.json({ ok: true }))

// Counts every /api request per IP address (the health check is left out on purpose)
app.use('/api', apiLimiter)

app.get('/api/profile', requireAuth, async (req, res) => {
  const { data, error } = await supabase
    .from('profiles')
    .select('name, email, created_at')
    .eq('id', req.user.id)
    .single()
  if (error) return res.status(500).json({ error: 'Could not load profile' })
  res.json(data)
})

app.patch('/api/profile', requireAuth, async (req, res) => {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : ''
  if (name.length < 1 || name.length > 60) {
    return res.status(400).json({ error: 'Name must be 1 to 60 characters' })
  }
  const { data, error } = await supabase
    .from('profiles')
    .update({ name })
    .eq('id', req.user.id)
    .select('name, email, created_at')
    .single()
  if (error) return res.status(500).json({ error: 'Could not save profile' })
  res.json(data)
})

app.use('/api/reviews', requireAuth, reviews)

// Catch-all error handler (bad JSON, body too large, unexpected errors)
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large' })
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid request' })
  console.error(err)
  res.status(500).json({ error: 'Server error' })
})

export default app
