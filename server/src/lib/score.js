// Quality score from 0 to 100. Every finding takes points off, by how serious it is.
// Each severity has a cap, so many small problems can never hide one big one.
export const WEIGHTS = {
  critical: { points: 30, cap: 90 },
  high: { points: 8, cap: 48 },
  medium: { points: 3, cap: 30 },
  low: { points: 1, cap: 15 },
}

export function gradeFor(value) {
  if (value >= 90) return 'Excellent'
  if (value >= 75) return 'Good'
  if (value >= 50) return 'Needs work'
  return 'Poor'
}

export function computeScore(findings) {
  const counts = { critical: 0, high: 0, medium: 0, low: 0 }
  for (const f of findings) if (f.severity in counts) counts[f.severity]++
  let penalty = 0
  const breakdown = Object.entries(WEIGHTS).map(([severity, { points, cap }]) => {
    const taken = Math.min(counts[severity] * points, cap)
    penalty += taken
    return { severity, count: counts[severity], points: taken }
  })
  const value = Math.max(0, Math.round(100 - penalty))
  return { value, grade: gradeFor(value), breakdown }
}
