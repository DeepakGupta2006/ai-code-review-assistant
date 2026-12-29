// Ranking maths for the leaderboard. Pure functions, so they are easy to test.
export const MIN_FOR_AVERAGE = 3 // reviews needed to appear in "Best average"
export const MIN_FOR_IMPROVED = 6 // reviews needed to appear in "Most improved" (3 first vs 3 latest)
export const TOP = 20

const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length
const round1 = (n) => Math.round(n * 10) / 10

// reviews: [{ user_id, overall_score, created_at }]  people: [{ id, name }]
export function buildLeaderboard(people, reviews, myId) {
  const byUser = new Map()
  for (const r of reviews) {
    if (typeof r.overall_score !== 'number') continue
    if (!byUser.has(r.user_id)) byUser.set(r.user_id, [])
    byUser.get(r.user_id).push(r)
  }
  const rows = []
  for (const p of people) {
    const list = (byUser.get(p.id) || []).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
    if (list.length === 0) continue
    const scores = list.map((r) => r.overall_score)
    const row = {
      name: (p.name || '').trim().slice(0, 60) || 'Anonymous',
      reviews: scores.length,
      average: round1(mean(scores)),
      best: Math.max(...scores),
      improvement: null,
      you: p.id === myId,
    }
    if (scores.length >= MIN_FOR_IMPROVED) row.improvement = round1(mean(scores.slice(-3)) - mean(scores.slice(0, 3)))
    rows.push(row)
  }
  const rank = (list) => list.slice(0, TOP).map((r, i) => ({ rank: i + 1, ...r }))
  const tie = (a, b) => b.reviews - a.reviews || a.name.localeCompare(b.name)
  return {
    average: rank(rows.filter((r) => r.reviews >= MIN_FOR_AVERAGE).sort((a, b) => b.average - a.average || tie(a, b))),
    improved: rank(rows.filter((r) => r.improvement !== null && r.improvement > 0).sort((a, b) => b.improvement - a.improvement || tie(a, b))),
  }
}
