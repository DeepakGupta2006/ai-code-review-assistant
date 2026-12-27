import { useTheme } from '../lib/theme'

export default function ThemeToggle({ className = '' }) {
  const [theme, setTheme] = useTheme()
  const next = theme === 'light' ? 'dark' : 'light'
  return (
    <button type="button" onClick={() => setTheme(next)} className={className}>
      {next === 'light' ? 'Light theme' : 'Dark theme'}
    </button>
  )
}
