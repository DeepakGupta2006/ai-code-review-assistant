import { Link } from 'react-router-dom'
import AuthForm from '../components/AuthForm'
import GitHubButton from '../components/GitHubButton'
import { loginError, supabase } from '../lib/supabase'

export default function Login() {
  async function login({ email, password }) {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
  }

  return (
    <AuthForm title="Log in" button="Log in" onSubmit={login} extra={<GitHubButton />} initialMessage={loginError}
      fields={[{ name: 'email', label: 'Email', type: 'email', autoComplete: 'email' }, { name: 'password', label: 'Password', type: 'password', autoComplete: 'current-password' }]}>
      <Link to="/signup">Create account</Link>
      <Link to="/forgot-password">Forgot password?</Link>
    </AuthForm>
  )
}
