import { ESLint } from 'eslint'
import js from '@eslint/js'
import globals from 'globals'
import security from 'eslint-plugin-security'
import react from 'eslint-plugin-react'
import { RULE_HELP } from './rules.js'

// Our own rule set. noInlineConfig stops the checked code from switching rules off.
// Files with import/export are modules. Plain scripts are checked as scripts, so
// top-level functions that are meant to be used elsewhere are not reported as unused.
function makeEslint(sourceType) {
  return new ESLint({
    overrideConfigFile: true,
    overrideConfig: [
      {
        files: ['**/*.js'],
        plugins: { security, react },
        languageOptions: {
          ecmaVersion: 'latest',
          sourceType,
          globals: { ...globals.browser, ...globals.node, ...globals.es2021 },
          parserOptions: { ecmaFeatures: { jsx: true } },
        },
        linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'off' },
        rules: {
          ...js.configs.recommended.rules,
          ...security.configs.recommended.rules,
          'security/detect-object-injection': 'off', // too many false alarms
          'no-unused-vars': ['warn', { vars: sourceType === 'module' ? 'all' : 'local' }],
          'no-redeclare': ['error', { builtinGlobals: false }],
          'react/jsx-uses-vars': 'error',
          'react/jsx-uses-react': 'error',
          'react/jsx-no-undef': 'error',
          eqeqeq: 'warn',
          'prefer-const': 'warn',
          'no-var': 'warn',
        },
      },
    ],
  })
}

const asModule = makeEslint('module')
const asScript = makeEslint('script')
const MODULE_SYNTAX = /^\s*(import\s|export\s)/m

const META = {
  'no-undef': { category: 'imports', severity: 'high' },
  'react/jsx-no-undef': { category: 'imports', severity: 'high' },
  'no-unused-vars': { category: 'unused', severity: 'low' },
  'no-unreachable': { category: 'bug', severity: 'medium' },
  'no-dupe-keys': { category: 'bug', severity: 'high' },
  'no-dupe-args': { category: 'bug', severity: 'high' },
  'no-redeclare': { category: 'bug', severity: 'medium' },
  'no-cond-assign': { category: 'bug', severity: 'high' },
  'no-const-assign': { category: 'bug', severity: 'high' },
  'no-self-assign': { category: 'bug', severity: 'medium' },
  'use-isnan': { category: 'bug', severity: 'high' },
  'valid-typeof': { category: 'bug', severity: 'high' },
  'no-empty': { category: 'style', severity: 'low' },
  eqeqeq: { category: 'style', severity: 'low' },
  'prefer-const': { category: 'style', severity: 'low' },
  'no-var': { category: 'style', severity: 'low' },
  'security/detect-eval-with-expression': { category: 'security', severity: 'high' },
}

function toFinding(m) {
  if (m.fatal || !m.ruleId) {
    return {
      source: 'eslint',
      rule: 'syntax-error',
      category: 'syntax',
      severity: 'critical',
      issue: m.message.replace(/^Parsing error: /, 'Syntax error: '),
      explanation: 'The code cannot be parsed, so it will not run at all.',
      suggested_fix: 'Fix the syntax: check brackets, quotes and commas near this line.',
      line_number: m.line || 1,
    }
  }
  const isSecurity = m.ruleId.startsWith('security/')
  const meta = META[m.ruleId] || {
    category: isSecurity ? 'security' : 'style',
    severity: isSecurity ? 'medium' : m.severity === 2 ? 'medium' : 'low',
  }
  const help = RULE_HELP[m.ruleId]
  return {
    source: 'eslint',
    rule: m.ruleId,
    category: meta.category,
    severity: meta.severity,
    issue: m.message,
    explanation: help?.why || `Flagged by ESLint rule ${m.ruleId}.`,
    suggested_fix: help?.fix || null,
    line_number: m.line || null,
  }
}

export async function runEslint(code) {
  const linter = MODULE_SYNTAX.test(code) ? asModule : asScript
  const [result] = await linter.lintText(code, { filePath: 'submission.js' })
  return result.messages.map(toFinding)
}
