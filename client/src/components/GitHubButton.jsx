import { useState } from 'react'
import { supabase } from '../lib/supabase'

// "Continue with GitHub": Supabase handles the whole OAuth flow and sends the person back to this site
export default function GitHubButton() {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function go() {
    setBusy(true)
    setMessage('')
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'github',
      options: { redirectTo: window.location.origin },
    })
    if (error) {
      setMessage(error.message)
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2">
      <p className="text-center text-xs text-muted">or</p>
      <button
        type="button"
        onClick={go}
        disabled={busy}
        className="w-full rounded-md bg-raised p-2 font-semibold text-ink hover:bg-line disabled:opacity-50"
      >
        {busy ? 'Opening GitHub...' : 'Continue with GitHub'}
      </button>
      {message && (
        <p role="alert" className="text-sm text-accent">
          {message}
        </p>
      )}
    </div>
  )
}
