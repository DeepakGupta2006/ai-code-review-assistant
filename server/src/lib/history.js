import { z } from 'zod'
import { gradeFor } from './score.js'
import { LANGUAGE_IDS } from './languages.js'

// Score ranges for the grade filter (same bands as the quality score)
export const GRADE_RANGES = { excellent: [90, 100], good: [75, 89], needs_work: [50, 74], poor: [0, 49] }
export const SORTS = ['newest', 'oldest', 'score_high', 'score_low']

// Keep only letters, numbers, dots, dashes, underscores and spaces.
// This makes the search text safe to put into a database filter.
export function cleanSearch(raw) {
  if (typeof raw !== 'string') return ''
  return raw
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}._ -]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60)
}

const one = (v) => (Array.isArray(v) ? v[0] : v)

// Reads ?q=&language=&grade=&ai=&sort=&page=&pageSize=. A wrong value falls back to the default, never an error.
const listQuery = z.object({
  q: z.preprocess((v) => cleanSearch(one(v)), z.string()),
  language: z.preprocess(one, z.enum(['all', ...LANGUAGE_IDS]).catch('all')),
  grade: z.preprocess(one, z.enum(['all', ...Object.keys(GRADE_RANGES)]).catch('all')),
  ai: z.preprocess(one, z.enum(['all', 'yes']).catch('all')),
  sort: z.preprocess(one, z.enum(SORTS).catch('newest')),
  page: z.preprocess(one, z.coerce.number().int().min(1).max(100000).catch(1)),
  pageSize: z.preprocess(one, z.coerce.number().int().min(1).max(50).catch(10)),
})

export const parseListQuery = (query) => listQuery.parse(query || {})

// One row of the history list
export function shapeItem(row) {
  const counts = { critical: 0, high: 0, medium: 0, low: 0 }
  for (const f of row.review_findings || []) if (f.severity in counts) counts[f.severity]++
  const ai = row.ai_status === 'done'
  const score = row.overall_score ?? null
  return {
    id: row.id,
    project_name: row.projects?.project_name || 'Untitled review',
    file_name: row.file_name || null,
    language: row.language,
    score,
    grade: score === null ? null : gradeFor(score),
    counts,
    total_findings: counts.critical + counts.high + counts.medium + counts.low,
    ai,
    docs: Boolean(row.docs_at),
    snippet: ai && row.summary ? row.summary.slice(0, 160) : null,
    created_at: row.created_at,
  }
}
