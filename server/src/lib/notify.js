import { supabase } from './supabase.js'
import { mailEnabled, sendMail, allowMail } from './mail.js'
import { buildEmail } from './emailTemplate.js'
import { languageLabel } from './languages.js'

const reviewTitle = ({ project_name, file_name, language }) => {
  const name = (project_name || '').trim()
  if (name && name !== 'Untitled review') return name
  return file_name || `${languageLabel(language)} snippet`
}

const appUrl = () => ((process.env.CLIENT_ORIGIN || '').split(',')[0] || 'http://localhost:5173').trim().replace(/\/+$/, '')

// Emails the person who owns these reviews, but only if mail is set up and they switched it on.
// Always safe to call without await: it never throws.
export async function notifyReviews(userId, reviewIds, kind = 'static') {
  try {
    if (!mailEnabled() || reviewIds.length === 0) return { sent: false, reason: 'off' }
    const { data: profile } = await supabase.from('profiles').select('name, email, email_notifications').eq('id', userId).single()
    if (!profile?.email_notifications || !profile.email) return { sent: false, reason: 'opted_out' }
    if (!allowMail(userId)) return { sent: false, reason: 'rate_limited' }

    const { data: rows } = await supabase
      .from('reviews')
      .select('id, language, file_name, overall_score, projects!inner(project_name, user_id)')
      .in('id', reviewIds)
      .eq('projects.user_id', userId)
    if (!rows?.length) return { sent: false, reason: 'no_reviews' }
    const { data: findings } = await supabase.from('review_findings').select('review_id, severity').in('review_id', rows.map((r) => r.id))

    const reviews = rows.map((r) => {
      const counts = { critical: 0, high: 0, medium: 0, low: 0 }
      for (const f of findings || []) if (f.review_id === r.id && f.severity in counts) counts[f.severity]++
      return { id: r.id, title: reviewTitle({ project_name: r.projects?.project_name, file_name: r.file_name, language: r.language }), language: r.language, score: r.overall_score, counts }
    })
    const mail = buildEmail({ name: profile.name, kind, reviews, appUrl: appUrl() })
    const out = await sendMail({ to: profile.email, ...mail })
    return { sent: out.ok, reason: out.reason }
  } catch (err) {
    console.error('Notify failed:', err.message)
    return { sent: false, reason: 'error' }
  }
}
