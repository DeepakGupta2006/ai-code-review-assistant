import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { supabase } from './lib/supabase.js'
import { requireAuth } from './middleware/auth.js'

const app = express()
app.use(cors())
app.use(express.json({ limit: '1mb' }))

app.get('/health', (req, res) => res.json({ ok: true }))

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

const port = process.env.PORT || 5000
app.listen(port, () => console.log(`Server running on http://localhost:${port}`))
