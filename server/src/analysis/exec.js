import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const run = promisify(execFile)

export class ToolError extends Error {
  constructor(kind, message) {
    super(message)
    this.kind = kind // 'missing' | 'timeout' | 'failed'
  }
}

export const PYTHON = process.env.PYTHON_CMD || (process.platform === 'win32' ? 'python' : 'python3')

// Analysis tools get only these variables, so they never see our secret keys
const SAFE_ENV_KEYS = ['PATH', 'Path', 'SystemRoot', 'windir', 'TEMP', 'TMP', 'TMPDIR', 'HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA']

function safeEnv(extra = {}) {
  const env = {}
  for (const key of SAFE_ENV_KEYS) if (process.env[key]) env[key] = process.env[key]
  return { ...env, PYTHONDONTWRITEBYTECODE: '1', PYTHONIOENCODING: 'utf-8', ...extra }
}

// Runs a command and returns its output even when the exit code is not 0
// (linters exit with 1 when they find problems).
export async function runCommand(cmd, args, { cwd, timeout = 20000, env } = {}) {
  try {
    const { stdout, stderr } = await run(cmd, args, {
      cwd,
      timeout,
      maxBuffer: 10 * 1024 * 1024,
      env: safeEnv(env),
      windowsHide: true,
    })
    return { code: 0, stdout, stderr }
  } catch (err) {
    if (err.code === 'ENOENT') throw new ToolError('missing', `${cmd} was not found`)
    if (err.killed) throw new ToolError('timeout', `${cmd} took too long`)
    return { code: err.code, stdout: err.stdout || '', stderr: err.stderr || '' }
  }
}

// Gives the callback a fresh private folder, then deletes it
export async function withTempDir(fn) {
  const dir = await mkdtemp(join(tmpdir(), 'review-'))
  try {
    return await fn(dir)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
