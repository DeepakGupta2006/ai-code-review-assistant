import * as prettier from 'prettier'
import { RULE_HELP } from './rules.js'

// Reports ONE finding if the file differs from Prettier's standard style
export async function runPrettier(code, language) {
  const original = code.replace(/\r\n/g, '\n')
  // Follow the file's own quote style, so single-quote code is not flagged on every line
  const singles = (original.match(/'/g) || []).length
  const doubles = (original.match(/"/g) || []).length
  let formatted
  try {
    formatted = await prettier.format(original, { parser: language === 'typescript' ? 'typescript' : 'babel', singleQuote: singles >= doubles })
  } catch {
    return [] // syntax errors are already reported by ESLint
  }
  if (formatted === original) return []

  const a = original.split('\n')
  const b = formatted.split('\n')
  let line = 0
  while (line < a.length && a[line] === b[line]) line++

  return [
    {
      source: 'prettier',
      rule: 'prettier/format',
      category: 'formatting',
      severity: 'low',
      issue: 'Formatting differs from the standard Prettier style',
      explanation: `${RULE_HELP.formatting.why} The first difference is near line ${line + 1}.`,
      suggested_fix: RULE_HELP.formatting.fix,
      line_number: line + 1,
    },
  ]
}
