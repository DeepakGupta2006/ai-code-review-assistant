import { z } from 'zod'

export const AI_CATEGORIES = ['bug', 'security', 'performance', 'readability', 'best_practice']
export const AI_SEVERITIES = ['critical', 'high', 'medium', 'low']

// A trimmed string cut to a safe length. Too-long text is shortened, not rejected.
const text = (max) => z.string().transform((s) => s.trim().slice(0, max))
const list = (max, len) =>
  z
    .array(z.unknown())
    .catch([])
    .transform((a) =>
      a
        .filter((x) => typeof x === 'string')
        .map((x) => x.trim().slice(0, len))
        .filter(Boolean)
        .slice(0, max),
    )

// One finding. Unknown categories or severities are repaired instead of throwing the whole review away.
export const aiFinding = z.object({
  line_number: z.number().int().nullable().catch(null),
  category: z.enum(AI_CATEGORIES).catch('best_practice'),
  severity: z.enum(AI_SEVERITIES).catch('medium'),
  issue: text(200),
  explanation: text(800).catch(''),
  suggested_fix: text(800).catch(''),
})

// A before/after refactoring example. Code is kept as written, only shortened if it is too long.
const code = (max) => z.string().transform((s) => s.replace(/\s+$/, '').slice(0, max))
export const aiRefactor = z.object({
  title: text(120).refine((s) => s.length > 0),
  line_number: z.number().int().nullable().catch(null),
  why: text(400).catch(''),
  before: code(1500).refine((s) => s.trim().length > 0),
  after: code(1500).refine((s) => s.trim().length > 0),
})

export const aiResult = z.object({
  summary: text(700).refine((s) => s.length > 0, 'The AI gave no summary'),
  strengths: list(5, 300),
  improvements: list(8, 400),
  findings: z.array(z.unknown()).catch([]),
  refactors: z.array(z.unknown()).catch([]),
})
