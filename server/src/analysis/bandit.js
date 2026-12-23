import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { PYTHON, ToolError, runCommand, withTempDir } from './exec.js'
import { RULE_HELP } from './rules.js'

const SEVERITY = { HIGH: 'high', MEDIUM: 'medium', LOW: 'low' }

export async function runBandit(code) {
  return withTempDir(async (dir) => {
    await writeFile(join(dir, 'submission.py'), code)
    const r = await runCommand(PYTHON, ['-m', 'bandit', '-q', '-f', 'json', 'submission.py'], { cwd: dir })
    if (/No module named bandit/i.test(r.stderr)) throw new ToolError('missing', 'Bandit is not installed')
    let report
    try {
      report = JSON.parse(r.stdout)
    } catch {
      throw new ToolError('failed', 'Bandit gave unreadable output')
    }
    return (report.results || []).map((x) => {
      const help = RULE_HELP[x.test_id]
      return {
        source: 'bandit',
        rule: x.test_id,
        category: 'security',
        severity: SEVERITY[x.issue_severity] || 'medium',
        issue: x.issue_text,
        explanation: help?.why || `Security check ${x.test_id} (${x.test_name}).`,
        suggested_fix: help?.fix || null,
        line_number: x.line_number || null,
      }
    })
  })
}
