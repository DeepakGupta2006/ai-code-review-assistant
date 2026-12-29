// Numbers for the admin dashboard. Pure functions, so they are easy to test.
export const DAYS = 14

const dayKey = (d) => new Date(d).toISOString().slice(0, 10)
const countBy = (list, key) => {
  const out = {}
  for (const x of list) { const k = key(x); if (k) out[k] = (out[k] || 0) + 1 }
  return out
}

// profiles: [{ id, name, email, created_at, is_admin, show_on_leaderboard }]
// projects: [{ id, user_id }]   reviews: [{ project_id, language, overall_score, created_at, ai_status, docs_at }]
// findings: [{ severity, source }]
export function buildAdminStats({ profiles, projects, reviews, findings }, now = new Date()) {
  const owner = new Map(projects.map((p) => [p.id, p.user_id]))
  const perUser = new Map()
  for (const r of reviews) {
    const u = owner.get(r.project_id)
    if (!u) continue
    const e = perUser.get(u) || { reviews: 0, last: null }
    e.reviews++
    if (!e.last || r.created_at > e.last) e.last = r.created_at
    perUser.set(u, e)
  }

  const scored = reviews.filter((r) => typeof r.overall_score === 'number')
  const today = dayKey(now)
  const days = []
  for (let i = DAYS - 1; i >= 0; i--) {
    const d = new Date(new Date(today + 'T00:00:00Z').getTime() - i * 86400000)
    days.push(d.toISOString().slice(0, 10))
  }
  const byDay = countBy(reviews, (r) => dayKey(r.created_at))
  const weekAgo = now.getTime() - 7 * 86400000
  const activeUsers = new Set()
  for (const r of reviews) if (new Date(r.created_at).getTime() >= weekAgo && owner.get(r.project_id)) activeUsers.add(owner.get(r.project_id))

  return {
    totals: {
      users: profiles.length,
      admins: profiles.filter((p) => p.is_admin).length,
      activeUsers7d: activeUsers.size,
      reviews: reviews.length,
      aiReviews: reviews.filter((r) => r.ai_status === 'done').length,
      docs: reviews.filter((r) => r.docs_at).length,
      findings: findings.length,
      averageScore: scored.length ? Math.round((scored.reduce((s, r) => s + r.overall_score, 0) / scored.length) * 10) / 10 : null,
    },
    byLanguage: Object.entries(countBy(reviews, (r) => r.language)).map(([language, count]) => ({ language, count })).sort((a, b) => b.count - a.count),
    bySeverity: ['critical', 'high', 'medium', 'low'].map((s) => ({ severity: s, count: findings.filter((f) => f.severity === s).length })),
    perDay: days.map((date) => ({ date, count: byDay[date] || 0 })),
    users: profiles
      .map((p) => ({
        id: p.id,
        name: (p.name || '').trim() || '(no name)',
        email: p.email || '',
        joined: p.created_at || null,
        reviews: perUser.get(p.id)?.reviews || 0,
        lastReview: perUser.get(p.id)?.last || null,
        isAdmin: Boolean(p.is_admin),
        onLeaderboard: Boolean(p.show_on_leaderboard),
      }))
      .sort((a, b) => b.reviews - a.reviews || String(b.joined).localeCompare(String(a.joined)))
      .slice(0, 100),
  }
}
