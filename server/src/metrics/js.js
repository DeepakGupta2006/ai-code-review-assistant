import * as espree from 'espree'
import { parse as tsParse } from '@typescript-eslint/typescript-estree'
import { visitorKeys as tsKeys } from '@typescript-eslint/visitor-keys'

const FUNCTIONS = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression'])
const LOOPS = new Set(['ForStatement', 'ForInStatement', 'ForOfStatement', 'WhileStatement', 'DoWhileStatement'])
const LOGICAL = new Set(['&&', '||', '??'])

function parse(code) {
  const base = { ecmaVersion: 'latest', loc: true, comment: true, ecmaFeatures: { jsx: true } }
  const moduleFirst = /^\s*(import\s|export\s)/m.test(code)
  const order = moduleFirst ? ['module', 'script'] : ['script', 'module']
  let lastError
  for (const sourceType of order) {
    try {
      return espree.parse(code, { ...base, sourceType })
    } catch (err) {
      lastError ??= err
    }
  }
  throw lastError
}

function nameFromParent(node, parent) {
  if (node.id?.name) return node.id.name
  if (!parent) return '(anonymous)'
  if (parent.type === 'VariableDeclarator' && parent.id?.name) return parent.id.name
  if ((parent.type === 'Property' || parent.type === 'MethodDefinition' || parent.type === 'PropertyDefinition') && parent.key) {
    return parent.key.name || String(parent.key.value ?? '(anonymous)')
  }
  if (parent.type === 'AssignmentExpression') {
    const l = parent.left
    if (l.type === 'MemberExpression' && l.property?.name) return l.property.name
    if (l.type === 'Identifier') return l.name
  }
  return '(anonymous)'
}

// Lines of code: total, blank, comment-only and real code
function countLines(code, comments) {
  const lines = code.split('\n')
  if (lines.length > 1 && lines.at(-1) === '') lines.pop()
  const commentOnly = new Set()
  for (const c of comments) {
    for (let n = c.loc.start.line; n <= c.loc.end.line; n++) {
      const text = lines[n - 1] ?? ''
      const before = n === c.loc.start.line ? text.slice(0, c.loc.start.column) : ''
      const after = n === c.loc.end.line ? text.slice(c.loc.end.column) : ''
      if (before.trim() === '' && after.trim() === '') commentOnly.add(n)
    }
  }
  const blank = lines.filter((l) => l.trim() === '').length
  const comment = [...commentOnly].filter((n) => (lines[n - 1] ?? '').trim() !== '').length
  return { total: lines.length, blank, comment, code: lines.length - blank - comment }
}

export function jsMetrics(code) {
  return measure(parse(code), code, espree.VisitorKeys)
}

// TypeScript: the same measuring, with the TypeScript parser (tries plain TS first, then TSX)
export function tsMetrics(code) {
  let ast
  try {
    ast = tsParse(code, { loc: true, comment: true, jsx: false })
  } catch (err) {
    try {
      ast = tsParse(code, { loc: true, comment: true, jsx: true })
    } catch {
      throw err
    }
  }
  return measure(ast, code, tsKeys)
}

function measure(ast, code, keys) {
  const functions = []
  let classes = 0
  let fileDecisions = 0

  // fn = the function we are inside (or null at the top level)
  function walk(node, parent, fn, depth) {
    if (!node || typeof node.type !== 'string') return
    let nextFn = fn
    let nextDepth = depth

    if (FUNCTIONS.has(node.type)) {
      nextFn = {
        name: nameFromParent(node, parent),
        line: node.loc.start.line,
        end_line: node.loc.end.line,
        length: node.loc.end.line - node.loc.start.line + 1,
        params: node.params.length,
        complexity: 1,
        nesting: 0,
      }
      functions.push(nextFn)
      nextDepth = 0
    } else if (node.type === 'ClassDeclaration' || node.type === 'ClassExpression') {
      classes++
    }

    // Decision points add 1 to the function they are in, and to the file total
    let decision = 0
    switch (node.type) {
      case 'IfStatement':
      case 'ConditionalExpression':
      case 'CatchClause':
        decision = 1
        break
      case 'SwitchCase':
        decision = node.test ? 1 : 0
        break
      case 'LogicalExpression':
        decision = LOGICAL.has(node.operator) ? 1 : 0
        break
      case 'AssignmentExpression':
        decision = ['&&=', '||=', '??='].includes(node.operator) ? 1 : 0
        break
      default:
        decision = LOOPS.has(node.type) ? 1 : 0
    }
    if (decision) {
      fileDecisions += decision
      if (nextFn && nextFn === fn) fn.complexity += decision
    }

    // Nesting depth: loops, if, switch and try add a level. "else if" does not.
    const isElseIf = node.type === 'IfStatement' && parent?.type === 'IfStatement' && parent.alternate === node
    if (LOOPS.has(node.type) || node.type === 'SwitchStatement' || node.type === 'TryStatement' || (node.type === 'IfStatement' && !isElseIf)) {
      nextDepth = depth + 1
      if (nextFn) nextFn.nesting = Math.max(nextFn.nesting, nextDepth)
    }

    for (const key of keys[node.type] || []) {
      const child = node[key]
      if (Array.isArray(child)) for (const c of child) walk(c, node, nextFn, nextDepth)
      else walk(child, node, nextFn, nextDepth)
    }
  }
  walk(ast, null, null, 0)

  return { functions, classes, fileComplexity: 1 + fileDecisions, loc: countLines(code, ast.comments || []) }
}
