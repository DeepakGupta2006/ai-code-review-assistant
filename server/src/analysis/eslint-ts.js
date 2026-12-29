import { ESLint } from 'eslint'
import js from '@eslint/js'
import globals from 'globals'
import security from 'eslint-plugin-security'
import tseslint from 'typescript-eslint'
import { RULE_HELP } from './rules.js'

// TypeScript is checked with ESLint and the TypeScript parser (no type information, so it is fast
// and needs no project files). noInlineConfig stops the checked code from switching rules off.
const eslint = new ESLint({
  overrideConfigFile: true,
  overrideConfig: [
    js.configs.recommended,
    ...tseslint.configs.recommended,
    {
      files: ['**/*.ts', '**/*.tsx'],
      plugins: { security },
      languageOptions: { globals: { ...globals.browser, ...globals.node, ...globals.es2021 } },
      linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'off' },
      rules: {
        ...security.configs.recommended.rules,
        'security/detect-object-injection': 'off',
        'no-undef': 'off', // TypeScript itself reports unknown names
        'no-unused-vars': 'off',
        '@typescript-eslint/no-unused-vars': 'warn',
        '@typescript-eslint/ban-ts-comment': 'warn',
        eqeqeq: 'warn',
        'prefer-const': 'warn',
        'no-var': 'warn',
      },
    },
  ],
})

const META = {
  '@typescript-eslint/no-explicit-any': { category: 'best_practice', severity: 'low' },
  '@typescript-eslint/no-unused-vars': { category: 'unused', severity: 'low' },
  '@typescript-eslint/ban-ts-comment': { category: 'best_practice', severity: 'low' },
  '@typescript-eslint/no-non-null-assertion': { category: 'best_practice', severity: 'low' },
  '@typescript-eslint/no-empty-object-type': { category: 'best_practice', severity: 'low' },
  '@typescript-eslint/no-require-imports': { category: 'best_practice', severity: 'low' },
  'no-unreachable': { category: 'bug', severity: 'medium' },
  'no-dupe-keys': { category: 'bug', severity: 'high' },
  'no-cond-assign': { category: 'bug', severity: 'high' },
  'no-const-assign': { category: 'bug', severity: 'high' },
  'no-empty': { category: 'style', severity: 'low' },
  eqeqeq: { category: 'style', severity: 'low' },
  'prefer-const': { category: 'style', severity: 'low' },
  'no-var': { category: 'style', severity: 'low' },
  'security/detect-eval-with-expression': { category: 'security', severity: 'high' },
}

const TS_HELP = {
  '@typescript-eslint/no-explicit-any': {
    why: '"any" turns off type checking for this value, so mistakes are no longer caught.',
    fix: 'Use a real type, an interface, a generic, or "unknown" and check it before use.',
  },
  '@typescript-eslint/no-unused-vars': {
    why: 'A variable, import or parameter is declared but never used.',
    fix: 'Delete it, or use it.',
  },
  '@typescript-eslint/ban-ts-comment': {
    why: 'A @ts-ignore style comment hides a type error instead of fixing it.',
    fix: 'Fix the type error. If you must suppress it, use @ts-expect-error with a reason.',
  },
  '@typescript-eslint/no-non-null-assertion': {
    why: 'The "!" tells TypeScript a value is never null. If you are wrong, the program crashes.',
    fix: 'Check for null first, or use optional chaining (?.).',
  },
}

function toFinding(m) {
  if (m.fatal || !m.ruleId) {
    return {
      source: 'eslint',
      rule: 'syntax-error',
      category: 'syntax',
      severity: 'critical',
      issue: m.message.replace(/^Parsing error: /, 'Syntax error: '),
      explanation: 'The code cannot be parsed, so it will not compile.',
      suggested_fix: 'Fix the syntax: check brackets, quotes, commas and type annotations near this line.',
      line_number: m.line || 1,
    }
  }
  const isSecurity = m.ruleId.startsWith('security/')
  const meta = META[m.ruleId] || {
    category: isSecurity ? 'security' : 'style',
    severity: isSecurity ? 'medium' : m.severity === 2 ? 'medium' : 'low',
  }
  const help = TS_HELP[m.ruleId] || RULE_HELP[m.ruleId]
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

export async function runEslintTs(code) {
  let [result] = await eslint.lintText(code, { filePath: 'submission.ts' })
  // JSX in a .ts file fails to parse, so try again as .tsx
  if (result.messages.some((m) => m.fatal)) {
    const [tsx] = await eslint.lintText(code, { filePath: 'submission.tsx' })
    if (!tsx.messages.some((m) => m.fatal)) result = tsx
  }
  return result.messages.map(toFinding)
}
