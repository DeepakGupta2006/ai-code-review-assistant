// Helpers for the dashboard (history list)
import { LANGUAGES } from './languages'

export const PAGE_SIZE = 10
export const DEFAULTS = { q: '', language: 'all', grade: 'all', ai: 'all', sort: 'newest', page: 1 }

export const LANGUAGE_OPTIONS = [['all', 'All languages'], ...LANGUAGES.map((l) => [l.id, l.label])]
export const GRADE_OPTIONS = [
  ['all', 'Any score'],
  ['excellent', 'Excellent (90+)'],
  ['good', 'Good (75 to 89)'],
  ['needs_work', 'Needs work (50 to 74)'],
  ['poor', 'Poor (under 50)'],
]
export const AI_OPTIONS = [['all', 'All reviews'], ['yes', 'AI reviewed only']]
export const SORT_OPTIONS = [
  ['newest', 'Newest first'],
  ['oldest', 'Oldest first'],
  ['score_high', 'Best score first'],
  ['score_low', 'Worst score first'],
]

const allowed = (options) => options.map(([value]) => value)
const pick = (value, options, fallback) => (allowed(options).includes(value) ? value : fallback)

// Read the filters from the address bar. Anything unknown becomes the default.
export function filtersFromParams(params) {
  const page = Number.parseInt(params.get('page') || '1', 10)
  return {
    q: (params.get('q') || '').slice(0, 60),
    language: pick(params.get('language'), LANGUAGE_OPTIONS, DEFAULTS.language),
    grade: pick(params.get('grade'), GRADE_OPTIONS, DEFAULTS.grade),
    ai: pick(params.get('ai'), AI_OPTIONS, DEFAULTS.ai),
    sort: pick(params.get('sort'), SORT_OPTIONS, DEFAULTS.sort),
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  }
}

// Write the filters to the address bar. Default values are left out to keep the address short.
export function paramsFromFilters(filters) {
  const params = new URLSearchParams()
  for (const key of Object.keys(DEFAULTS)) {
    if (filters[key] !== DEFAULTS[key] && filters[key] !== '') params.set(key, String(filters[key]))
  }
  return params
}

export function apiQuery(filters) {
  const params = paramsFromFilters(filters)
  params.set('pageSize', String(PAGE_SIZE))
  return params.toString()
}

export const hasActiveFilters = (f) => f.q !== '' || f.language !== 'all' || f.grade !== 'all' || f.ai !== 'all'

export function formatDate(iso) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
}

// Text colour for each grade. The grade is always written out too, so colour is never the only signal.
export const GRADE_TEXT = { Excellent: 'text-brand', Good: 'text-brand', 'Needs work': 'text-accent', Poor: 'text-danger' }
