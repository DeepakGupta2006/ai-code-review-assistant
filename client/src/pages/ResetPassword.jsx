import { Link } from 'react-router-dom'
import AuthForm from '../components/AuthForm'
import { supabase } from '../lib/supabase'

export default function ResetPassword() {
  async function reset({ password }) {
    const { error } = await supabase.auth.updateUser({ password })
    if (error) throw error
    return 'Password updated.'
  }

  return (
    <AuthForm title="New password" button="Save password" onSubmit={reset}
      fields={[{ name: 'password', label: 'New password (8+ characters)', type: 'password', autoComplete: 'new-password' }]}>
      <Link to="/">Go to home</Link>
    </AuthForm>
  )
}
