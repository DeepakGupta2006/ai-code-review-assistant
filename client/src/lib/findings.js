export const SEVERITIES = ['critical', 'high', 'medium', 'low']

export const CATEGORY_LABELS = {
  syntax: 'Syntax errors',
  imports: 'Missing imports and undefined names',
  bug: 'Likely bugs',
  security: 'Security',
  performance: 'Performance',
  complexity: 'Complexity and code smells',
  unused: 'Unused code',
  duplicate: 'Duplicate code',
  readability: 'Readability',
  best_practice: 'Best practices',
  formatting: 'Formatting',
  style: 'Code style',
}
const CATEGORY_ORDER = Object.keys(CATEGORY_LABELS)

export const SOURCE_LABELS = { ai: 'AI review', static: 'Tools' }
// Tool findings come from eslint, prettier, pylint, bandit, jscpd or the metrics step; AI findings have source "ai"
export const isAi = (f) => f.source === 'ai'

export function countBy(findings, key) {
  const counts = {}
  for (const f of findings) counts[f[key]] = (counts[f[key]] || 0) + 1
  return counts
}

export function filterFindings(findings, { severity = 'all', category = 'all', source = 'all' }) {
  return findings.filter(
    (f) =>
      (severity === 'all' || f.severity === severity) &&
      (category === 'all' || f.category === category) &&
      (source === 'all' || (source === 'ai' ? isAi(f) : !isAi(f))),
  )
}

// Returns [{ key, label, items }] in a fixed, readable order
export function groupFindings(findings, group) {
  const buckets = new Map()
  for (const f of findings) {
    const key = group === 'category' ? f.category : f.severity
    if (!buckets.has(key)) buckets.set(key, [])
    buckets.get(key).push(f)
  }
  const order = group === 'category' ? CATEGORY_ORDER : SEVERITIES
  const known = order.filter((k) => buckets.has(k))
  const other = [...buckets.keys()].filter((k) => !order.includes(k))
  return [...known, ...other].map((key) => ({
    key,
    label: group === 'category' ? CATEGORY_LABELS[key] || key : key[0].toUpperCase() + key.slice(1),
    items: buckets.get(key),
  }))
}

const GUTTER = { critical: 'mk-high', high: 'mk-high', medium: 'mk-medium', low: 'mk-low', info: 'mk-low' }

// Monaco decorations: a coloured bar for every finding, and a highlighted line for the selected one
export function buildDecorations(findings, selectedId, lineCount) {
  const out = []
  for (const f of findings) {
    if (!f.line_number) continue
    const line = Math.min(Math.max(f.line_number, 1), lineCount)
    out.push({
      range: { startLineNumber: line, startColumn: 1, endLineNumber: line, endColumn: 1 },
      options: {
        isWholeLine: true,
        linesDecorationsClassName: `mk ${GUTTER[f.severity] || 'mk-low'}`,
        className: f.id === selectedId ? 'mk-selected-line' : undefined,
      },
    })
  }
  return out
}
