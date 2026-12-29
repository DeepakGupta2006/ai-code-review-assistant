// Measures code in Java, C, C++, C#, Go, PHP and Rust without a full parser.
// It removes comments and strings first, finds each function, then counts the decision points
// (if, for, while, case, catch, &&, ||, ...) inside it. The numbers follow the same rules as the
// JavaScript and Python measuring, so scores and code smells mean the same thing in every language.
import { strip, balancedText, lineStarts, lineAt } from '../generic/strip.js'

const word = (list) => `(?<![\\w$])(?:${list})(?![\\w$])`
const TERNARY = '(?<=\\s)\\?(?![>.?=\\[])(?!\\s+(?:extends|super)\\b)'

// What counts as one more path through a function
const DECISIONS = {
  java: new RegExp(`${word('if|for|while|case|catch')}|&&|\\|\\||${TERNARY}`, 'g'),
  c: new RegExp(`${word('if|for|while|case')}|(?<=\\s)&&(?=\\s)|\\|\\||${TERNARY}`, 'g'),
  cpp: new RegExp(`${word('if|for|while|case|catch')}|(?<=\\s)&&(?=\\s)|\\|\\||${TERNARY}`, 'g'),
  csharp: new RegExp(`${word('if|for|foreach|while|case|catch')}|&&|\\|\\||\\?\\?|${TERNARY}`, 'g'),
  go: new RegExp(`${word('if|for|case')}|&&|\\|\\|`, 'g'),
  rust: new RegExp(`${word('if|while|for|loop')}|=>|&&|(?<![(,=]\\s{0,3})(?<!\\bmove\\s{0,3})\\|\\|`, 'g'),
  php: new RegExp(`${word('if|elseif|for|foreach|while|case|catch|and|or|xor')}|&&|\\|\\||\\?\\?|\\?(?![>.=-])`, 'g'),
}

// Words that look like a function call but are not a function
const NOT_FUNCTIONS = new Set([
  'if', 'for', 'foreach', 'while', 'switch', 'catch', 'synchronized', 'using', 'lock', 'fixed', 'unsafe', 'try',
  'do', 'else', 'return', 'sizeof', 'typeof', 'nameof', 'new', 'when', 'await', 'throw', 'delete', 'defined',
  'alignof', 'decltype', 'static_assert', 'checked', 'unchecked', 'yield', 'elseif', 'declare',
])
const DECLARATION = /\b(?:class|struct|interface|enum|record|union|namespace|trait|impl)\s*$/
const CLASS_BODY = /(?<![\w.])(?:class|struct|interface|trait|enum|record|union)\b[^;{}()=]*\{/g
const CONTROL_SEGMENT = /^\s*(?:if|for|foreach|while|do|switch|try|match|loop|select)\b/

function matchBraces(clean) {
  const match = new Int32Array(clean.length).fill(-1)
  const depth = new Int16Array(clean.length)
  const stack = []
  for (let i = 0; i < clean.length; i++) {
    if (clean[i] === '{') { depth[i] = Math.min(stack.length, 32000); stack.push(i) }
    else if (clean[i] === '}' && stack.length) match[stack.pop()] = i
  }
  match.depth = depth // how many "{" this one sits inside
  return match
}

// Where the statement that ends at `at` begins: the last ; { or } that is not inside brackets
// ("(" ... ")"). Braces inside the arguments of an annotation or a call do not count.
function headBoundary(text, at) {
  let depth = 0
  const stop = Math.max(0, at - 3000)
  for (let i = at - 1; i >= stop; i--) {
    const ch = text[i]
    if (ch === ')') depth++
    else if (ch === '(') depth = Math.max(0, depth - 1)
    else if (depth === 0 && (ch === ';' || ch === '{' || ch === '}')) return i
  }
  return stop - 1
}

function matchClose(text, open, openCh, closeCh) {
  let depth = 0
  for (let i = open; i < text.length; i++) {
    if (text[i] === openCh) depth++
    else if (text[i] === closeCh && --depth === 0) return i
  }
  return -1
}

const skipSpace = (text, i) => {
  while (i < text.length && /\s/.test(text[i])) i++
  return i
}

// What may follow the ")" of a function header before the "{"
function restIsOk(rest) {
  let r = rest.trim()
  for (let guard = 0; guard < 20 && r; guard++) {
    const before = r
    r = r.replace(/^(?:(?:const|override|final|volatile|mutable)\b|&&|&)\s*/, '')
    r = r.replace(/^noexcept\b\s*(?:\((?:[^()]|\([^()]*\))*\))?\s*/, '')
    r = r.replace(/^=\s*0\s*/, '')
    r = r.replace(/^[A-Z][A-Z0-9_]{2,}\b\s*(?:\((?:[^()]|\([^()]*\))*\))?\s*/, '') // a trailing macro such as NOEXCEPT or OVERRIDE
    if (/^(?:throws|where)\b/.test(r)) r = r.replace(/^(?:throws|where)\b[^:]*/, '')
    if (/^->/.test(r)) r = r.replace(/^->[^:{]*/, '')
    r = r.trim()
    if (r === before) break
  }
  return r === '' || (r[0] === ':' && r[1] !== ':')
}

// Java, C, C++ and C#: look at every "{" and check whether it opens a function body
function findCFamily(clean, match, language) {
  const found = []
  for (let p = clean.indexOf('{'); p !== -1; p = clean.indexOf('{', p + 1)) {
    if (match[p] < 0) continue
    const boundary = headBoundary(clean, p)
    const headStart = Math.max(boundary + 1, p - 3000)
    let head = clean.slice(headStart, p)
    // an enum constant with its own body ("IDENTITY() { ... }") is not a function
    if (head.trimStart().startsWith(',')) continue
    if (boundary >= 0 && clean[boundary] === '{' && /\benum\s+[\w$]+[^{;}]*$/.test(clean.slice(Math.max(0, boundary - 200), boundary))) continue
    // annotations and attributes (@Override, @Route("/x"), [HttpGet], [[nodiscard]]) are not part of the name
    head = head.replace(/@\w+(?:\.\w+)*(?:\s*\((?:[^()]|\([^()]*\))*\))?/g, (m) => ' '.repeat(m.length))
    head = head.replace(/\[\[?[^[\]]*\]?\]/g, (m) => ' '.repeat(m.length))
    // In C, functions are only defined at the top of a file. A name(...) { inside another function is a macro.
    if (language === 'c' && match.depth[p] > 0) continue
    // Try each "(...)" group in the head. A macro in front of the real name ("API(int) name(args)") is skipped.
    let accepted = null
    for (let q = head.indexOf('('); q !== -1 && !accepted; q = head.indexOf('(', q + 1)) {
      // only groups that start at the top level of the head
      const upTo = head.slice(0, q)
      let open = 0
      for (const ch of upTo) { if (ch === '(') open++; else if (ch === ')') open-- }
      if (open !== 0) continue
      const nm = /((?:[A-Za-z_~][\w~]*::)*operator\s*(?:\(\s*\)|\[\s*\]|[^\s\w()[\]]+|[A-Za-z_]\w*))\s*$/.exec(upTo) || /([A-Za-z_~][\w:~]*)\s*(?:<[^<>()]*(?:<[^<>()]*>[^<>()]*)*>)?\s*$/.exec(upTo)
      if (!nm) continue
      const name = nm[1]
      const bare = name.split('::').pop()
      if (NOT_FUNCTIONS.has(bare)) continue
      const before = upTo.slice(0, upTo.length - nm[0].length)
      if (/\bnew\s*$/.test(before) || /[=.]\s*$/.test(before) || DECLARATION.test(before)) continue
      if (before.trim() === '' && /^[A-Z][A-Z0-9_]+$/.test(bare)) continue // an ALL_CAPS(...) { is a macro
      const close = matchClose(head, q, '(', ')')
      if (close < 0) continue
      if (!restIsOk(head.slice(close + 1))) continue
      accepted = { name, nm, before, q, close }
    }
    if (!accepted) continue
    const { name, nm, before, q, close } = accepted
    found.push({ name, nameIndex: headStart + before.length + nm[0].indexOf(name), params: head.slice(q + 1, close), open: p })
  }
  return found
}

function findGo(clean, match) {
  const found = []
  const re = /\bfunc\b/g
  let m
  while ((m = re.exec(clean))) {
    let i = skipSpace(clean, m.index + 4)
    let name = '(anonymous)'
    let paramsOpen = -1
    const ident = (at) => /^[A-Za-z_]\w*/.exec(clean.slice(at, at + 80))
    const afterGenerics = (at) => {
      let k = skipSpace(clean, at)
      if (clean[k] === '[') {
        const e = matchClose(clean, k, '[', ']')
        if (e < 0) return -1
        k = skipSpace(clean, e + 1)
      }
      return k
    }
    if (clean[i] === '(') {
      const close = matchClose(clean, i, '(', ')')
      if (close < 0) continue
      const j = skipSpace(clean, close + 1)
      const nm = clean.slice(close + 1, j).includes('\n') ? null : ident(j)
      if (nm && nm[0] === 'func') continue
      const k = nm ? afterGenerics(j + nm[0].length) : -1
      if (nm && k > 0 && clean[k] === '(') {
        name = nm[0]
        paramsOpen = k // a method: the first brackets were the receiver
      } else paramsOpen = i // a function literal
    } else {
      const nm = ident(i)
      if (!nm) continue
      const k = afterGenerics(i + nm[0].length)
      if (k < 0 || clean[k] !== '(') continue
      name = nm[0]
      paramsOpen = k
    }
    const paramsClose = matchClose(clean, paramsOpen, '(', ')')
    if (paramsClose < 0) continue
    // look for the "{" that starts the body, on the same line as the end of the header
    let depth = 0
    let open = -1
    for (let k = paramsClose + 1; k < clean.length; k++) {
      const ch = clean[k]
      if (ch === '(' || ch === '[') depth++
      else if (ch === ')' || ch === ']') { depth--; if (depth < 0) break } // we left the brackets this "func" type was inside
      else if (ch === '{' && depth === 0) { open = k; break }
      else if (depth === 0 && (ch === '}' || ch === '\n')) break
    }
    if (open < 0 || match[open] < 0) continue
    // "map[string]func(int){}" and "[]func()" are types, not function bodies
    if (name === '(anonymous)' && /\]\s*$/.test(clean.slice(Math.max(0, m.index - 3), m.index))) continue
    found.push({ name, nameIndex: m.index, params: clean.slice(paramsOpen + 1, paramsClose), open })
  }
  // A "func(...)" type used as a parameter or return type of another function is followed by that
  // function's own "{", so the same body would be counted twice. Keep the named function.
  const named = new Set(found.filter((f) => f.name !== '(anonymous)').map((f) => f.open))
  const seen = new Set()
  return found
    .reverse() // the real function literal is the last "func" before its "{"
    .filter((f) => {
      if (f.name === '(anonymous)' && (named.has(f.open) || seen.has(f.open))) return false
      seen.add(f.open)
      return true
    })
    .reverse()
}

function findRust(clean, match) {
  const found = []
  const re = /\bfn\s+([A-Za-z_]\w*)/g
  let m
  while ((m = re.exec(clean))) {
    let k = skipSpace(clean, m.index + m[0].length)
    if (clean[k] === '<') {
      let depth = 0
      for (; k < clean.length; k++) {
        if (clean[k] === '-' && clean[k + 1] === '>') { k++; continue }
        if (clean[k] === '<') depth++
        else if (clean[k] === '>' && --depth === 0) break
      }
      k = skipSpace(clean, k + 1)
    }
    if (clean[k] !== '(') continue
    const close = matchClose(clean, k, '(', ')')
    if (close < 0) continue
    let depth = 0
    let open = -1
    for (let j = close + 1; j < clean.length; j++) {
      const ch = clean[j]
      if (ch === '(' || ch === '[') depth++
      else if (ch === ')' || ch === ']') depth--
      else if (depth === 0 && ch === ';') break
      else if (depth === 0 && ch === '{') { open = j; break }
    }
    if (open < 0 || match[open] < 0) continue
    found.push({ name: m[1], nameIndex: m.index, params: clean.slice(k + 1, close), open })
  }
  return found
}

function findPhp(clean, match) {
  const found = []
  const re = /(?<![\w$>:])function\b\s*&?\s*([A-Za-z_]\w*)?\s*\(/g
  let m
  while ((m = re.exec(clean))) {
    const k = m.index + m[0].length - 1
    const close = matchClose(clean, k, '(', ')')
    if (close < 0) continue
    let depth = 0
    let open = -1
    for (let j = close + 1; j < clean.length; j++) {
      const ch = clean[j]
      if (ch === '(') depth++
      else if (ch === ')') depth--
      else if (depth === 0 && ch === ';') break
      else if (depth === 0 && ch === '{') { open = j; break }
    }
    if (open < 0 || match[open] < 0) continue
    found.push({ name: m[1] || '(anonymous)', nameIndex: m.index, params: clean.slice(k + 1, close), open })
  }
  return found
}

function countParams(text, language) {
  const t = text.trim()
  if (t === '' || t === 'void') return 0
  const parts = []
  let depth = 0
  let cur = ''
  for (const ch of t) {
    if ('([{<'.includes(ch)) depth++
    else if (')]}>'.includes(ch)) depth = Math.max(0, depth - 1)
    if (ch === ',' && depth === 0) { parts.push(cur); cur = '' } else cur += ch
  }
  parts.push(cur)
  return parts.filter((p) => {
    const s = p.trim()
    if (s === '') return false
    if (language === 'rust' && /^(?:&\s*(?:mut\s+)?|mut\s+)?self\b/.test(s)) return false
    return true
  }).length
}

const countMatches = (re, text) => (text.match(re) || []).length

export function genericMetrics(code, language) {
  const { clean: stripped, commentOnly } = strip(code, language)
  const { clean, problem } = balancedText(stripped, ['c', 'cpp', 'csharp'].includes(language))
  if (problem) {
    const err = new Error(`Syntax problem near line ${problem.line}: ${problem.message}`)
    err.reason = 'syntax'
    throw err
  }

  const starts = lineStarts(clean)
  const match = matchBraces(clean)
  const finder = { go: findGo, rust: findRust, php: findPhp }[language] || findCFamily
  const decisions = DECISIONS[language]

  const functions = finder(clean, match, language)
    .map((f) => ({ ...f, close: match[f.open] }))
    .sort((a, b) => a.open - b.open)

  // Which function sits inside which (a closure inside a method, for example)
  const stack = []
  for (const f of functions) {
    while (stack.length && stack.at(-1).close < f.open) stack.pop()
    f.parent = stack.at(-1) || null
    f.children = []
    f.parent?.children.push(f)
    stack.push(f)
  }

  const measured = functions.map((f) => {
    const raw = countMatches(decisions, clean.slice(f.open + 1, f.close))
    f.raw = raw
    return f
  })

  const out = measured.map((f) => {
    const own = f.raw - f.children.reduce((sum, c) => sum + c.raw, 0)
    // nesting: how deep the if / loop / switch / try blocks go inside this function
    let depth = 0
    let max = 0
    const kinds = []
    const skip = new Map(f.children.map((c) => [c.open, c.close]))
    for (let i = f.open + 1; i < f.close; i++) {
      const ch = clean[i]
      if (ch === '{') {
        if (skip.has(i)) { i = skip.get(i); continue }
        const boundary = headBoundary(clean, i)
        const control = CONTROL_SEGMENT.test(clean.slice(Math.max(boundary + 1, i - 400), i))
        kinds.push(control)
        if (control) { depth++; if (depth > max) max = depth }
      } else if (ch === '}') {
        if (kinds.pop()) depth--
      }
    }
    const startLine = lineAt(starts, f.nameIndex)
    const endLine = lineAt(starts, f.close)
    return {
      name: f.name,
      line: startLine,
      end_line: endLine,
      length: endLine - startLine + 1,
      params: countParams(f.params, language),
      complexity: 1 + own,
      nesting: max,
    }
  })

  const lines = code.split('\n')
  if (lines.length > 1 && lines.at(-1) === '') lines.pop()
  const blank = lines.filter((l) => l.trim() === '').length
  const comment = [...commentOnly].filter((n) => (lines[n - 1] ?? '').trim() !== '').length
  const loc = { total: lines.length, blank, comment, code: lines.length - blank - comment }

  return {
    functions: out,
    classes: countMatches(CLASS_BODY, clean),
    fileComplexity: 1 + countMatches(decisions, clean),
    loc,
  }
}
