// Removes comments and the inside of strings, so the rules and the measuring code never
// get confused by "if" in a comment or a "{" inside a string.
// Every character keeps its place and line breaks stay, so line numbers do not change.

const C_STYLE = new Set(['java', 'c', 'cpp', 'csharp', 'go', 'php', 'rust'])

const isIdent = (ch) => !!ch && /[A-Za-z0-9_]/.test(ch)

// Returns:
//   clean       - comments and string contents replaced by spaces
//   noComments  - comments replaced by spaces, strings kept (for finding hard-coded secrets)
//   commentOnly - Set of line numbers (1-based) that hold only a comment
export function strip(code, language) {
  if (!C_STYLE.has(language)) throw new Error(`strip: unsupported language ${language}`)
  const n = code.length
  const clean = code.split('')
  const noComments = code.split('')
  const isComment = new Uint8Array(n)
  const keepBreaks = (arr, from, to) => {
    for (let k = from; k < to; k++) if (arr[k] !== '\n' && arr[k] !== '\r') arr[k] = ' '
  }
  // A backslash at the end of a line inside a comment is kept: in a multi-line #define it tells the
  // preprocessor that the macro goes on, and the code after it must not be mistaken for normal code.
  const blankComment = (from, to) => {
    for (let k = from; k < to; k++) {
      const ch = code[k]
      if (ch === '\n' || ch === '\r') continue
      if (ch === '\\' && (code[k + 1] === '\n' || (code[k + 1] === '\r' && code[k + 2] === '\n'))) { isComment[k] = 1; continue }
      clean[k] = ' '
      noComments[k] = ' '
      isComment[k] = 1
    }
  }
  const blankString = (from, to) => keepBreaks(clean, from, to) // inner part only

  // Finds where a quoted string ends. Returns the index after the closing quote.
  function endOfString(start, quote, { multiline = false, verbatim = false } = {}) {
    let i = start
    while (i < n) {
      const c = code[i]
      if (verbatim) {
        if (c === '"') {
          if (code[i + 1] === '"') { i += 2; continue }
          return i
        }
        i++
        continue
      }
      if (c === '\\') { i += 2; continue }
      if (c === quote) return i
      if (c === '\n' && !multiline) return i // an unfinished string stops at the end of the line
      i++
    }
    return n
  }

  let i = 0
  while (i < n) {
    const c = code[i]
    const d = code[i + 1]

    // line comments
    if ((c === '/' && d === '/') || (language === 'php' && c === '#' && d !== '[')) {
      let j = code.indexOf('\n', i)
      if (j === -1) j = n
      blankComment(i, j)
      i = j
      continue
    }
    // block comments (nested in Rust)
    if (c === '/' && d === '*') {
      let depth = 1
      let j = i + 2
      while (j < n && depth > 0) {
        if (code[j] === '*' && code[j + 1] === '/') { depth--; j += 2 } else if (language === 'rust' && code[j] === '/' && code[j + 1] === '*') { depth++; j += 2 } else j++
      }
      blankComment(i, j)
      i = j
      continue
    }

    // Go raw strings
    if (language === 'go' && c === '`') {
      let j = code.indexOf('`', i + 1)
      if (j === -1) j = n
      blankString(i + 1, j)
      i = j + 1
      continue
    }
    // Rust raw strings: r"..." and r#"..."#
    if (language === 'rust' && c === 'r' && !isIdent(code[i - 1])) {
      const m = /^r(#*)"/.exec(code.slice(i, i + 12))
      if (m) {
        const close = '"' + m[1]
        let j = code.indexOf(close, i + m[0].length)
        if (j === -1) j = n
        blankString(i + m[0].length, j)
        i = j + close.length
        continue
      }
    }
    // C++ raw strings: R"delim( ... )delim"
    if (language === 'cpp' && c === 'R' && d === '"' && !isIdent(code[i - 1])) {
      const m = /^R"([^()\\\s]{0,16})\(/.exec(code.slice(i, i + 24))
      if (m) {
        const close = ')' + m[1] + '"'
        let j = code.indexOf(close, i + m[0].length)
        if (j === -1) j = n
        blankString(i + m[0].length, j)
        i = j + close.length
        continue
      }
    }
    // PHP heredoc / nowdoc
    if (language === 'php' && c === '<' && code.startsWith('<<<', i)) {
      const m = /^<<<[ \t]*(['"]?)([A-Za-z_]\w*)\1\r?\n/.exec(code.slice(i, i + 80))
      if (m) {
        const re = new RegExp(`^[ \\t]*${m[2]}\\b`, 'm')
        const rest = code.slice(i + m[0].length)
        const hit = re.exec(rest)
        const j = hit ? i + m[0].length + hit.index : n
        blankString(i + m[0].length, j)
        i = j
        continue
      }
    }
    // Java text blocks
    if (language === 'java' && c === '"' && d === '"' && code[i + 2] === '"') {
      let j = i + 3
      while (j < n && !(code[j] === '"' && code[j + 1] === '"' && code[j + 2] === '"')) j += code[j] === '\\' ? 2 : 1
      blankString(i + 3, Math.min(j, n))
      i = Math.min(j + 3, n)
      continue
    }
    // C# verbatim strings: @"..." (and $@"...")
    if (language === 'csharp' && ((c === '@' && d === '"') || (c === '$' && d === '@' && code[i + 2] === '"') || (c === '@' && d === '$' && code[i + 2] === '"'))) {
      const open = code.indexOf('"', i)
      const j = endOfString(open + 1, '"', { verbatim: true })
      blankString(open + 1, j)
      i = j + 1
      continue
    }

    // normal strings
    if (c === '"') {
      const j = endOfString(i + 1, '"', { multiline: language === 'php' || language === 'rust' })
      blankString(i + 1, j)
      i = j + 1
      continue
    }
    if (c === "'") {
      if (language === 'php') {
        const j = endOfString(i + 1, "'", { multiline: true })
        blankString(i + 1, j)
        i = j + 1
        continue
      }
      // a character like 'a' or '\n'. A Rust lifetime ('a) or a C++ digit separator (1'000) is not one.
      if (d === '\\') {
        const j = code.indexOf("'", i + 3)
        const stop = code.indexOf('\n', i)
        if (j !== -1 && (stop === -1 || j < stop) && j - i <= 12) {
          blankString(i + 1, j)
          i = j + 1
          continue
        }
      } else if (d !== undefined && d !== '\n' && code[i + 2] === "'") {
        blankString(i + 1, i + 2)
        i += 3
        continue
      }
    }
    i++
  }

  // Lines that hold only a comment
  const commentOnly = new Set()
  let line = 1
  let lineHasCode = false
  let lineHasComment = false
  for (let k = 0; k <= n; k++) {
    const ch = k < n ? code[k] : '\n'
    if (ch === '\n') {
      if (lineHasComment && !lineHasCode) commentOnly.add(line)
      line++
      lineHasCode = false
      lineHasComment = false
    } else if (ch !== ' ' && ch !== '\t' && ch !== '\r') {
      if (isComment[k]) lineHasComment = true
      else lineHasCode = true
    }
  }

  return { clean: clean.join(''), noComments: noComments.join(''), commentOnly }
}

// Blanks C-style preprocessor lines (#include, #define ... with backslash continuations).
//   mode 'all'   : keep the code of every #if / #else branch
//   mode 'first' : keep only the first branch of each #if
//   mode 'last'  : keep only the #else branch of each #if that has one
// The branches are usually written so that each compiles on its own, but together their brackets may
// not match, so the callers try the modes one after the other.
export function blankPreprocessor(text, mode = 'all') {
  const lines = text.split('\n')
  const directive = lines.map(() => null)
  let continued = false
  lines.forEach((line, i) => {
    if (continued || /^[ \t]*#/.test(line)) {
      directive[i] = continued ? 'continued' : /^[ \t]*#[ \t]*(\w+)/.exec(line)?.[1] || 'other'
      continued = /\\\r?$/.test(line)
    }
  })
  // which #if blocks have an #else
  const hasElse = []
  const open = []
  lines.forEach((_, i) => {
    const d = directive[i]
    if (d === 'if' || d === 'ifdef' || d === 'ifndef') { open.push(hasElse.length); hasElse.push(false) }
    else if (['else', 'elif', 'elifdef', 'elifndef'].includes(d) && open.length) hasElse[open.at(-1)] = true
    else if (d === 'endif') open.pop()
  })
  const stack = []
  let next = 0
  return lines
    .map((line, i) => {
      const d = directive[i]
      if (d) {
        if (d === 'if' || d === 'ifdef' || d === 'ifndef') stack.push({ id: next++, inElse: false })
        else if (['else', 'elif', 'elifdef', 'elifndef'].includes(d) && stack.length) stack.at(-1).inElse = true
        else if (d === 'endif') stack.pop()
        return line.replace(/[^\r]/g, ' ')
      }
      const drop = mode === 'first' ? stack.some((f) => f.inElse) : mode === 'last' ? stack.some((f) => hasElse[f.id] && !f.inElse) : false
      return drop ? line.replace(/[^\r]/g, ' ') : line
    })
    .join('\n')
}

// The first way of reading the preprocessor branches in which the brackets match.
// Returns { clean, problem }: problem is null when some reading works.
export function balancedText(stripped, usesPreprocessor) {
  if (!usesPreprocessor) return { clean: stripped, problem: bracketProblem(stripped) }
  let firstProblem = null
  for (const mode of ['all', 'first', 'last']) {
    const text = blankPreprocessor(stripped, mode)
    const problem = bracketProblem(text)
    if (!problem) return { clean: text, problem: null }
    firstProblem ||= problem
  }
  return { clean: blankPreprocessor(stripped, 'all'), problem: firstProblem }
}

export function lineStarts(text) {
  const starts = [0]
  for (let i = 0; i < text.length; i++) if (text[i] === '\n') starts.push(i + 1)
  return starts
}

// 1-based line number of a character position (binary search)
export function lineAt(starts, index) {
  let lo = 0
  let hi = starts.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (starts[mid] <= index) lo = mid
    else hi = mid - 1
  }
  return lo + 1
}

// Looks for brackets that do not match. Returns { line, message } or null.
export function bracketProblem(clean) {
  const pairs = { ')': '(', ']': '[', '}': '{' }
  const names = { '(': ')', '[': ']', '{': '}' }
  const starts = lineStarts(clean)
  const stack = []
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]
    if (ch === '(' || ch === '[' || ch === '{') stack.push([ch, i])
    else if (ch === ')' || ch === ']' || ch === '}') {
      const top = stack.pop()
      if (!top) return { line: lineAt(starts, i), message: `Unexpected "${ch}" with no matching "${pairs[ch]}"` }
      if (top[0] !== pairs[ch]) {
        return { line: lineAt(starts, i), message: `Expected "${names[top[0]]}" to close the "${top[0]}" from line ${lineAt(starts, top[1])}, but found "${ch}"` }
      }
    }
  }
  if (stack.length) {
    const [ch, at] = stack[stack.length - 1]
    return { line: lineAt(starts, at), message: `The "${ch}" is never closed (expected "${names[ch]}")` }
  }
  return null
}
