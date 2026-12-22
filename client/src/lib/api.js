import { supabase } from './supabase'

const API = import.meta.env.VITE_API_URL || 'http://localhost:5000'

export async function api(path, options = {}) {
  const { data } = await supabase.auth.getSession()
  const headers = { Authorization: `Bearer ${data.session?.access_token}` }
  // File uploads (FormData) set their own content type
  if (!(options.body instanceof FormData)) headers['Content-Type'] = 'application/json'
  const res = await fetch(`${API}${path}`, { ...options, headers })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'Something went wrong')
  return body
}
