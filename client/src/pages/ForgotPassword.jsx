import { Link } from 'react-router-dom'
import AuthForm from '../components/AuthForm'
import { supabase } from '../lib/supabase'

export default function ForgotPassword() {
  async function send({ email }) {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    if (error) throw error
    return 'If that account exists, a reset link has been sent.'
  }

  return (
    <AuthForm title="Forgot password" button="Send reset link" onSubmit={send}
      fields={[{ name: 'email', label: 'Email', type: 'email', autoComplete: 'email' }]}>
      <Link to="/login">Back to login</Link>
    </AuthForm>
  )
}
