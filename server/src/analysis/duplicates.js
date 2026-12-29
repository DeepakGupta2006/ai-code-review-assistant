import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { getJscpdReport } from 'jscpd'
import { ToolError, withTempDir } from './exec.js'
import { RULE_HELP } from './rules.js'
import { LANGUAGES } from '../lib/languages.js'

// Finds repeated blocks inside one file with jscpd
export async function runDuplicates(code, language) {
  const file = LANGUAGES[language]?.file || 'submission.js'
  return withTempDir(async (dir) => {
    await writeFile(join(dir, file), code)
    let report
    try {
      report = getJscpdReport([dir, '--min-tokens', '40', '--min-lines', '5', '--silent'], { timeout: 20000 })
    } catch (err) {
      throw new ToolError(err.code === 'JSCPD_NO_BINARY' ? 'missing' : 'failed', 'jscpd could not run')
    }
    return report.duplicates.map((d) => ({
      source: 'jscpd',
      rule: 'duplicate-code',
      category: 'duplicate',
      severity: d.lines >= 15 ? 'medium' : 'low',
      issue: `Duplicated block of ${d.lines} lines (also at lines ${d.secondFile.start} to ${d.secondFile.end})`,
      explanation: RULE_HELP.duplicate.why,
      suggested_fix: RULE_HELP.duplicate.fix,
      line_number: d.firstFile.start,
    }))
  })
}
