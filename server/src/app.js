import express from 'express'
import cors from 'cors'
import { supabase } from './lib/supabase.js'
import { requireAuth } from './middleware/auth.js'
import reviews from './routes/reviews.js'
import leaderboard from './routes/leaderboard.js'
import admin from './routes/admin.js'
import { mailEnabled, sendMail, allowMail } from './lib/mail.js'
import { requireAdmin } from './middleware/admin.js'
import { apiLimiter } from './middleware/limits.js'

const app = express()
// Render and Vercel sit behind a proxy. This makes req.ip the real visitor, so the rate limits count the right person.
app.set('trust proxy', 1)
// CLIENT_ORIGIN lists the website addresses allowed to call this API, separated by commas
// (for example https://my-app.vercel.app). When it is empty, every address is allowed, which is fine on your own computer.
const origins = (process.env.CLIENT_ORIGIN || '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean)
app.use(cors(origins.length ? { origin: origins } : undefined))
app.use(express.json({ limit: '1mb' }))

app.get('/health', (req, res) => res.json({ ok: true }))

// Counts every /api request per IP address (the health check is left out on purpose)
app.use('/api', apiLimiter)

app.get('/api/profile', requireAuth, async (req, res) => {
  const { data, error } = await supabase
    .from('profiles')
    .select('name, email, created_at, show_on_leaderboard, is_admin, email_notifications')
    .eq('id', req.user.id)
    .single()
  if (error) return res.status(500).json({ error: 'Could not load profile' })
  res.json({ ...data, mail_available: mailEnabled() })
})

app.patch('/api/profile', requireAuth, async (req, res) => {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : ''
  if (name.length < 1 || name.length > 60) {
    return res.status(400).json({ error: 'Name must be 1 to 60 characters' })
  }
  const update = { name }
  if (req.body.showOnLeaderboard !== undefined) {
    if (typeof req.body.showOnLeaderboard !== 'boolean') return res.status(400).json({ error: 'showOnLeaderboard must be true or false' })
    update.show_on_leaderboard = req.body.showOnLeaderboard
  }
  if (req.body.emailNotifications !== undefined) {
    if (typeof req.body.emailNotifications !== 'boolean') return res.status(400).json({ error: 'emailNotifications must be true or false' })
    update.email_notifications = req.body.emailNotifications
  }
  const { data, error } = await supabase
    .from('profiles')
    .update(update)
    .eq('id', req.user.id)
    .select('name, email, created_at, show_on_leaderboard, is_admin, email_notifications')
    .single()
  if (error) return res.status(500).json({ error: 'Could not save profile' })
  res.json({ ...data, mail_available: mailEnabled() })
})

// Sends one test email to the logged-in user's own address, so setup can be checked
app.post('/api/profile/test-email', requireAuth, async (req, res) => {
  if (!mailEnabled()) return res.status(503).json({ error: 'Email is not set up on the server' })
  if (!req.user.email) return res.status(400).json({ error: 'Your account has no email address' })
  if (!allowMail(req.user.id, 3)) return res.status(429).json({ error: 'Too many test emails. Try again in an hour.' })
  const out = await sendMail({
    to: req.user.email,
    subject: 'Test email from AI Code Review',
    text: 'It works. Email notifications are set up.',
    html: '<p>It works. Email notifications are set up.</p>',
  })
  if (!out.ok) return res.status(502).json({ error: 'The email service refused the message. Check the sender address and API key.' })
  res.json({ ok: true })
})

app.use('/api/reviews', requireAuth, reviews)
app.use('/api/leaderboard', requireAuth, leaderboard)
app.use('/api/admin', requireAuth, requireAdmin, admin)

// Catch-all error handler (bad JSON, body too large, unexpected errors)
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large' })
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid request' })
  console.error(err)
  res.status(500).json({ error: 'Server error' })
})

export default app
