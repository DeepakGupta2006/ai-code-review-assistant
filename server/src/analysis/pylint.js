import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { PYTHON, ToolError, runCommand, withTempDir } from './exec.js'
import { RULE_HELP } from './rules.js'

const RC = `[MESSAGES CONTROL]
disable=import-error,no-name-in-module,missing-module-docstring,missing-class-docstring,missing-function-docstring,fixme,eval-used,exec-used

[FORMAT]
max-line-length=100
`

const UNUSED = new Set(['unused-import', 'unused-variable', 'unused-argument', 'unused-wildcard-import'])
const IMPORTS = new Set(['undefined-variable', 'undefined-loop-variable', 'used-before-assignment'])
const FORMATTING = new Set([
  'line-too-long', 'trailing-whitespace', 'trailing-newlines', 'missing-final-newline',
  'mixed-indentation', 'bad-indentation', 'multiple-statements', 'superfluous-parens', 'unnecessary-semicolon',
])

function classify(m) {
  const s = m.symbol
  if (s === 'syntax-error') return { category: 'syntax', severity: 'critical' }
  if (IMPORTS.has(s)) return { category: 'imports', severity: 'high' }
  if (UNUSED.has(s)) return { category: 'unused', severity: 'low' }
  if (FORMATTING.has(s)) return { category: 'formatting', severity: 'low' }
  if (m.type === 'fatal' || m.type === 'error') return { category: 'bug', severity: 'high' }
  if (m.type === 'warning') return { category: 'bug', severity: 'medium' }
  return { category: 'style', severity: 'low' }
}

function toFinding(m) {
  const help = RULE_HELP[m.symbol]
  return {
    source: 'pylint',
    rule: m.symbol,
    ...classify(m),
    issue: m.message,
    explanation: help?.why || `Flagged by Pylint rule ${m.symbol} (${m['message-id']}).`,
    suggested_fix: help?.fix || null,
    line_number: m.line || null,
  }
}

export async function runPylint(code) {
  return withTempDir(async (dir) => {
    await writeFile(join(dir, 'submission.py'), code)
    await writeFile(join(dir, 'pylintrc'), RC)
    const r = await runCommand(
      PYTHON,
      ['-m', 'pylint', '--rcfile=pylintrc', '--output-format=json', '--persistent=n', 'submission.py'],
      { cwd: dir, env: { PYLINTHOME: dir } },
    )
    if (/No module named pylint/i.test(r.stderr)) throw new ToolError('missing', 'Pylint is not installed')
    try {
      return JSON.parse(r.stdout || '[]').map(toFinding)
    } catch {
      throw new ToolError('failed', 'Pylint gave unreadable output')
    }
  })
}
