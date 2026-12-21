import { supabase } from '../lib/supabase.js'

export async function requireAuth(req, res, next) {
  const [type, token] = (req.headers.authorization || '').split(' ')
  if (type !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Please log in' })
  }
  const { data, error } = await supabase.auth.getUser(token)
  if (error) return res.status(401).json({ error: 'Session expired, log in again' })
  req.user = data.user
  next()
}
