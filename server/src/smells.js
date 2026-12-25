// Code smells: places where the numbers say the code will be hard to read, test or change.
// Each smell becomes a normal finding, so it shows in the list and next to the line in the editor.
export const LIMITS = {
  complexity: { medium: 10, high: 20 },
  length: { low: 50, medium: 100 },
  params: { low: 5, medium: 7 },
  nesting: { low: 4, medium: 6 },
  fileLines: 500,
}

const label = (fn) => (fn.name === '(anonymous)' ? `The anonymous function on line ${fn.line}` : `Function "${fn.name}"`)

function pick(value, steps) {
  // steps: { low?, medium?, high? } thresholds; returns the highest severity exceeded
  if (steps.high !== undefined && value > steps.high) return 'high'
  if (steps.medium !== undefined && value > steps.medium) return 'medium'
  if (steps.low !== undefined && value > steps.low) return 'low'
  return null
}

const make = (rule, severity, line, issue, explanation, fix) => ({
  source: 'metrics',
  rule,
  category: 'complexity',
  severity,
  issue,
  explanation,
  suggested_fix: fix,
  line_number: line,
})

const RANK = { critical: 0, high: 1, medium: 2, low: 3 }
const MAX_SMELLS = 30

export function findSmells({ functions, loc }) {
  const out = []
  for (const fn of functions) {
    let sev = pick(fn.complexity, LIMITS.complexity)
    if (sev) {
      out.push(make(
        'high-complexity', sev, fn.line,
        `${label(fn)} is very complex (complexity ${fn.complexity})`,
        'Cyclomatic complexity counts the different paths through a function. Above 10 it becomes hard to understand and to test, because every extra path needs its own test.',
        'Split the function into smaller functions that each do one job, and replace long if/else chains with early returns or a lookup table.',
      ))
    }
    sev = pick(fn.length, LIMITS.length)
    if (sev) {
      out.push(make(
        'long-function', sev, fn.line,
        `${label(fn)} is ${fn.length} lines long`,
        'Long functions usually do several jobs at once. They are harder to read, reuse and test.',
        'Move each separate step into its own small function with a clear name.',
      ))
    }
    sev = pick(fn.params, LIMITS.params)
    if (sev) {
      out.push(make(
        'too-many-parameters', sev, fn.line,
        `${label(fn)} takes ${fn.params} parameters`,
        'Many parameters make a function hard to call correctly, because the order is easy to mix up.',
        'Group related values into one object (or one class) and pass that instead.',
      ))
    }
    sev = pick(fn.nesting, LIMITS.nesting)
    if (sev) {
      out.push(make(
        'deep-nesting', sev, fn.line,
        `${label(fn)} is nested ${fn.nesting} levels deep`,
        'Deeply nested if and loop blocks are hard to follow because you must keep many conditions in mind at once.',
        'Use early returns (guard clauses) to handle the simple cases first, and move inner blocks into helper functions.',
      ))
    }
  }
  if (loc.code > LIMITS.fileLines) {
    out.push(make(
      'large-file', 'low', 1,
      `This file has ${loc.code} lines of code`,
      'Large files are hard to navigate and often mix unrelated jobs.',
      'Split the file into smaller modules, one topic per file.',
    ))
  }
  out.sort((a, b) => RANK[a.severity] - RANK[b.severity] || a.line_number - b.line_number)
  return out.slice(0, MAX_SMELLS)
}
