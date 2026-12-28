import { createClient } from '@supabase/supabase-js'

// If GitHub (or Supabase) sends the person back with an error, it is in the address.
// Read it now, before the router moves to /login and the address is lost.
function readLoginError() {
  try {
    const query = new URLSearchParams(window.location.search)
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const text = query.get('error_description') || hash.get('error_description') || ''
    return text.replace(/\+/g, ' ')
  } catch {
    return ''
  }
}
export const loginError = readLoginError()

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
)
