import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ToolError, runCommand, withTempDir } from './exec.js'
import { LANGUAGES } from '../lib/languages.js'

// cppcheck prints its messages on stderr, one per line, in the format we ask for below
const TEMPLATE = '{line}|{severity}|{id}|{message}'

const SEVERITY = { error: 'high', warning: 'medium', style: 'low', performance: 'low', portability: 'low' }
const CATEGORY = { error: 'bug', warning: 'bug', style: 'readability', performance: 'performance', portability: 'best_practice' }
// Mistakes that can be used to take over a program
const CRITICAL = new Set(['bufferAccessOutOfBounds', 'arrayIndexOutOfBounds', 'arrayIndexOutOfBoundsCond', 'doubleFree', 'deallocuse', 'returnDanglingLifetime', 'nullPointer', 'negativeIndex'])
const SECURITY = new Set([...CRITICAL, 'memleak', 'resourceLeak', 'uninitvar', 'uninitStructMember', 'invalidPrintfArgType_s', 'wrongPrintfScanfArgNum', 'invalidscanf', 'outOfBounds', 'stlOutOfBounds'])

export function parseCppcheck(text) {
  const findings = []
  for (const raw of text.split('\n')) {
    const m = /^(\d+)\|(error|warning|style|performance|portability)\|([\w.-]+)\|(.*)$/.exec(raw.trim())
    if (!m) continue
    const [, line, type, id, message] = m
    findings.push({
      source: 'cppcheck',
      rule: id,
      category: SECURITY.has(id) ? 'security' : CATEGORY[type],
      severity: CRITICAL.has(id) ? 'critical' : SEVERITY[type],
      issue: message.slice(0, 300),
      explanation: `cppcheck reported this (${type}). It checks C and C++ for memory mistakes, undefined behaviour and common bugs.`,
      suggested_fix: null,
      line_number: Number(line),
    })
  }
  return findings
}

export async function runCppcheck(code, language) {
  const file = LANGUAGES[language].file
  return withTempDir(async (dir) => {
    await writeFile(join(dir, file), code, 'utf8')
    const r = await runCommand(
      'cppcheck',
      [
        `--language=${language === 'c' ? 'c' : 'c++'}`,
        '--enable=warning,style,performance,portability',
        '--suppress=missingInclude',
        '--suppress=missingIncludeSystem',
        '--suppress=unusedFunction',
        '--quiet',
        `--template=${TEMPLATE}`,
        file,
      ],
      { cwd: dir, timeout: 25000 },
    )
    const out = `${r.stderr}\n${r.stdout}`
    if (r.code !== 0 && !/\|/.test(out)) throw new ToolError('failed', 'cppcheck could not finish')
    return parseCppcheck(out)
  })
}
