import { runEslint } from './eslint.js'
import { runPrettier } from './prettier.js'
import { runPylint } from './pylint.js'
import { runBandit } from './bandit.js'
import { runDuplicates } from './duplicates.js'
import { runEslintTs } from './eslint-ts.js'
import { runPatterns } from './patterns.js'
import { runCppcheck } from './cppcheck.js'

export const MAX_FINDINGS = 200
export const RANK = { critical: 0, high: 1, medium: 2, low: 3, info: 4 }

const TOOLS = {
  javascript: [['eslint', runEslint], ['prettier', runPrettier], ['jscpd', runDuplicates]],
  typescript: [['eslint', runEslintTs], ['prettier', runPrettier], ['jscpd', runDuplicates]],
  python: [['pylint', runPylint], ['bandit', runBandit], ['jscpd', runDuplicates]],
  java: [['built-in rules', runPatterns], ['jscpd', runDuplicates]],
  c: [['cppcheck', runCppcheck], ['built-in rules', runPatterns], ['jscpd', runDuplicates]],
  cpp: [['cppcheck', runCppcheck], ['built-in rules', runPatterns], ['jscpd', runDuplicates]],
  csharp: [['built-in rules', runPatterns], ['jscpd', runDuplicates]],
  go: [['built-in rules', runPatterns], ['jscpd', runDuplicates]],
  php: [['built-in rules', runPatterns], ['jscpd', runDuplicates]],
  rust: [['built-in rules', runPatterns], ['jscpd', runDuplicates]],
}

const REASONS = {
  missing: 'is not installed on the server',
  timeout: 'took too long',
  failed: 'could not finish',
}

// Stage 1 of the review: run every static tool for this language at the same time.
// A tool that fails is skipped and reported, and never stops the others.
export async function analyze({ code, language }) {
  const tools = TOOLS[language] || []
  const settled = await Promise.allSettled(tools.map(([, fn]) => fn(code, language)))

  let findings = []
  const ran = []
  const skipped = []
  settled.forEach((s, i) => {
    const name = tools[i][0]
    if (s.status === 'fulfilled') {
      ran.push(name)
      findings.push(...s.value)
    } else {
      skipped.push({ tool: name, reason: REASONS[s.reason?.kind] || REASONS.failed })
      if (s.reason?.kind !== 'missing') console.error(`${name} failed:`, s.reason)
    }
  })

  findings.sort((a, b) => RANK[a.severity] - RANK[b.severity] || (a.line_number ?? 0) - (b.line_number ?? 0))
  const total = findings.length
  const truncated = total > MAX_FINDINGS
  if (truncated) findings = findings.slice(0, MAX_FINDINGS)

  const bySeverity = {}
  for (const f of findings) bySeverity[f.severity] = (bySeverity[f.severity] || 0) + 1

  return { findings, ran, skipped, total, truncated, bySeverity }
}
