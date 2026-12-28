import { Link } from 'react-router-dom'
import AuthForm from '../components/AuthForm'
import GitHubButton from '../components/GitHubButton'
import { loginError, supabase } from '../lib/supabase'

export default function Signup() {
  async function signup({ name, email, password }) {
    const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { name } } })
    if (error) throw error
    if (!data.session) return 'Check your email to confirm your account.'
  }

  return (
    <AuthForm title="Sign up" button="Create account" onSubmit={signup} extra={<GitHubButton />} initialMessage={loginError}
      fields={[{ name: 'name', label: 'Name', type: 'text', autoComplete: 'name' }, { name: 'email', label: 'Email', type: 'email', autoComplete: 'email' }, { name: 'password', label: 'Password (8+ characters)', type: 'password', autoComplete: 'new-password' }]}>
      <Link to="/login">I already have an account</Link>
    </AuthForm>
  )
}
