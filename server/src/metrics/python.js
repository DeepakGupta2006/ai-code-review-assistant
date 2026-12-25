import { writeFile } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PYTHON, ToolError, runCommand, withTempDir } from '../analysis/exec.js'

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'py_metrics.py')

// Runs the small Python script that measures a file with Python's own parser.
export async function pythonMetrics(code) {
  return withTempDir(async (dir) => {
    await writeFile(join(dir, 'submission.py'), code, 'utf8')
    const r = await runCommand(PYTHON, ['-I', SCRIPT, 'submission.py'], { cwd: dir, timeout: 10000 })
    let data
    try {
      data = JSON.parse(r.stdout.trim().split('\n').at(-1) || '')
    } catch {
      throw new ToolError('failed', 'The Python metrics script gave unreadable output')
    }
    if (data.error) {
      const err = new ToolError('failed', 'The file has a syntax error, so it cannot be measured')
      err.reason = 'syntax'
      throw err
    }
    return data
  })
}
