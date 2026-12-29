import { supabase } from '../lib/supabase.js'

// Lets only admins through. Being an admin is a flag in the profiles table that you set yourself in the
// Supabase SQL editor. There is no way to become an admin from the website.
export async function requireAdmin(req, res, next) {
  const { data, error } = await supabase.from('profiles').select('is_admin').eq('id', req.user.id).single()
  if (error) return res.status(500).json({ error: 'Could not check your access' })
  if (!data?.is_admin) return res.status(403).json({ error: 'Admins only' })
  next()
}
