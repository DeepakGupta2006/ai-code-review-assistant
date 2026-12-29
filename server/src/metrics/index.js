import { jsMetrics, tsMetrics } from './js.js'
import { pythonMetrics } from './python.js'
import { genericMetrics } from './generic.js'
import { LANGUAGES } from '../lib/languages.js'
import { findSmells } from '../smells.js'

const round1 = (n) => Math.round(n * 10) / 10

// Measures a file and finds code smells. Throws if the file cannot be parsed
// (the static tools already report a syntax error in that case).
export async function computeMetrics({ code, language }) {
  const engine = LANGUAGES[language]?.engine
  let raw
  if (engine === 'python') raw = await pythonMetrics(code)
  else if (engine === 'ts') raw = tsMetrics(code)
  else if (engine === 'generic') raw = genericMetrics(code, language)
  else raw = jsMetrics(code)
  const { functions, classes, fileComplexity, loc } = raw

  const complexities = functions.map((f) => f.complexity)
  const top = [...functions]
    .sort((a, b) => b.complexity - a.complexity || a.line - b.line)
    .slice(0, 8)
    .map(({ name, line, complexity, length }) => ({ name, line, complexity, length }))

  const summary = {
    ok: true,
    loc,
    functions: functions.length,
    classes,
    fileComplexity,
    avgComplexity: functions.length ? round1(complexities.reduce((a, b) => a + b, 0) / functions.length) : 0,
    maxComplexity: functions.length ? Math.max(...complexities) : 0,
    maxFunctionLength: functions.length ? Math.max(...functions.map((f) => f.length)) : 0,
    maxNesting: functions.length ? Math.max(...functions.map((f) => f.nesting)) : 0,
    topFunctions: top,
  }
  const smells = findSmells({ functions, loc })
  return { summary, smells }
}
