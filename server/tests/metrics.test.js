import { it } from 'vitest'
import assert from 'node:assert/strict'
import { computeMetrics } from '../src/metrics/index.js'
import { jsMetrics } from '../src/metrics/js.js'
import { computeScore } from '../src/lib/score.js'
import { findSmells } from '../src/smells.js'
const t = (name, fn) => it(name, fn)
const fn = (m, name) => m.functions.find((f) => f.name === name)

await t('JS: cyclomatic complexity counted by hand', () => {
  const m = jsMetrics(`// header comment
function simple() { return 1 }

function a(x, y, z) {
  if (x && y) { return 1 }       // if +1, && +1
  else if (z || x) { return 2 }  // else-if +1, || +1
  for (const i of y) {           // +1
    while (i) { break }          // +1
  }
  switch (z) { case 1: break; case 2: break; default: break }  // 2 cases +2, default +0
  try { x() } catch (e) { y() }  // catch +1
  return x ? 1 : 2               // ?: +1
}
`)
  assert.equal(fn(m, 'simple').complexity, 1)
  assert.equal(fn(m, 'a').complexity, 1 + 2 + 2 + 1 + 1 + 2 + 1 + 1) // 11
  assert.equal(fn(m, 'a').params, 3)
  assert.equal(fn(m, 'simple').length, 1)
  assert.equal(fn(m, 'a').line, 4); assert.equal(fn(m, 'a').end_line, 13)
})

await t('JS: nesting depth ignores else-if, counts real nesting', () => {
  const m = jsMetrics(`function f(a){ if(a){ } else if(a>1){ } else if(a>2){ } }
function g(a){ if(a){ for(;;){ while(a){ if(a){} } } } }`)
  assert.equal(fn(m, 'f').nesting, 1)
  assert.equal(fn(m, 'g').nesting, 4)
})

await t('JS: names for arrows, methods, object props, assignments; classes counted; nested fn separate', () => {
  const m = jsMetrics(`const arrow = (a) => a ? 1 : 2
const obj = { run() { return 1 }, go: function () { return 2 } }
class Dog { bark(x) { if (x) { return 1 } } static make() { return new Dog() } }
exports.handler = function () { return 3 }
function outer() { function inner(a) { if (a) {} } return inner }
[1,2].map(x => x * 2)`)
  const names = m.functions.map((f) => f.name).sort()
  assert.deepEqual(names, ['(anonymous)', 'arrow', 'bark', 'go', 'handler', 'inner', 'make', 'outer', 'run'].sort())
  assert.equal(m.classes, 1)
  assert.equal(fn(m, 'arrow').complexity, 2)
  assert.equal(fn(m, 'outer').complexity, 1)  // inner's `if` is not counted in outer
  assert.equal(fn(m, 'inner').complexity, 2)
  assert.equal(fn(m, 'bark').complexity, 2)
})

await t('JS: ??, ||=, optional chaining', () => {
  const m = jsMetrics(`function f(a,b){ a ??= 1; const c = a ?? b; return a?.b?.c }`)
  assert.equal(fn(m, 'f').complexity, 3)
})

await t('JS: lines of code (blank, comment-only, code; trailing comment is still code)', () => {
  const m = jsMetrics(`// one
/* two
   three */

const a = 1 // trailing
/** doc */
function f() {}
`)
  assert.deepEqual(m.loc, { total: 7, blank: 1, comment: 4, code: 2 })
})

await t('JS: JSX and ES modules parse; script style too', () => {
  assert.equal(jsMetrics(`import React from 'react'\nexport default function App(){ return <div onClick={() => 1}>{1 && 2}</div> }`).functions.length, 2)
  assert.equal(jsMetrics(`var x = require('x'); function y(){}`).functions.length, 1)
})

await t('JS: syntax error throws', async () => {
  await assert.rejects(computeMetrics({ code: 'function (', language: 'javascript' }))
})

await t('Python: complexity, params, nesting, classes, names, loc', async () => {
  const code = `# comment
import os

class Shape:
    def area(self, a, b=1, *args, **kw):
        if a and b:           # if +1, and +1
            return 1
        elif a or b:          # elif +1, or +1
            return 2
        for i in a:           # +1
            while i:          # +1
                pass
        try:
            pass
        except ValueError:    # +1
            pass
        return [x for x in a if x]  # comprehension +1, if +1

def simple():
    return 1

async def deep(a):
    if a:
        for i in a:
            if i:
                with a:
                    pass
`
  const { summary } = await computeMetrics({ code, language: 'python' })
  assert.equal(summary.classes, 1)
  assert.equal(summary.functions, 3)
  const top = Object.fromEntries(summary.topFunctions.map((f) => [f.name, f]))
  assert.equal(top['Shape.area'].complexity, 1 + 2 + 2 + 1 + 1 + 1 + 2) // 10
  assert.equal(top.simple.complexity, 1)
  assert.equal(top.deep.complexity, 4) // if, for, if (with is not a branch)
  assert.equal(summary.fileComplexity, 1 + 9 + 3)
  assert.deepEqual(summary.loc, { total: 27, blank: 3, comment: 1, code: 23 })
})

await t('Python: params ignore self; nesting ignores elif', async () => {
  const { summary } = await computeMetrics({ code: `class A:\n    def m(self, a, b):\n        if a:\n            pass\n        elif b:\n            pass\n        else:\n            pass\n\ndef deep(a):\n    if a:\n        for i in a:\n            if i:\n                with a:\n                    pass\n`, language: 'python' })
  assert.equal(summary.maxNesting, 4)
  // inspect through smells path: build a long param list
  const r = await computeMetrics({ code: `def f(a,b,c,d,e,f,g,h): pass\nclass B:\n    def m(self,a,b,c,d,e,f,g): pass`, language: 'python' })
  const params = r.smells.filter((s) => s.rule === 'too-many-parameters')
  assert.equal(params.length, 2)
  assert.equal(params.find((s) => /"f"/.test(s.issue)).severity, 'medium') // 8 params
  assert.equal(params.find((s) => /B\.m/.test(s.issue)).severity, 'low')    // 7 params, self not counted
})

await t('Python: syntax error rejected', async () => {
  await assert.rejects(computeMetrics({ code: 'def f(:\n  pass', language: 'python' }))
})

await t('Python: sneaky code cannot run (it is only parsed)', async () => {
  const { summary } = await computeMetrics({ code: `import os\nos.system("echo hacked > /tmp/pwned_by_review")\ndef f(): pass\n`, language: 'python' })
  const { existsSync } = await import('node:fs')
  assert.equal(existsSync('/tmp/pwned_by_review'), false); assert.equal(summary.functions, 1)
})

await t('smells: thresholds and severities', () => {
  const mk = (o) => ({ name: 'f', line: 1, end_line: 1, length: 1, params: 0, complexity: 1, nesting: 0, ...o })
  const s = (fns, loc = { code: 10 }) => findSmells({ functions: fns, loc })
  assert.equal(s([mk({ complexity: 10 })]).length, 0)
  assert.equal(s([mk({ complexity: 11 })])[0].severity, 'medium')
  assert.equal(s([mk({ complexity: 21 })])[0].severity, 'high')
  assert.equal(s([mk({ length: 50 })]).length, 0)
  assert.equal(s([mk({ length: 51 })])[0].severity, 'low')
  assert.equal(s([mk({ length: 101 })])[0].severity, 'medium')
  assert.equal(s([mk({ params: 5 })]).length, 0); assert.equal(s([mk({ params: 6 })])[0].severity, 'low')
  assert.equal(s([mk({ nesting: 4 })]).length, 0); assert.equal(s([mk({ nesting: 5 })])[0].severity, 'low'); assert.equal(s([mk({ nesting: 7 })])[0].severity, 'medium')
  assert.equal(s([mk({})], { code: 501 })[0].rule, 'large-file')
  const f = s([mk({ complexity: 30, name: '(anonymous)', line: 9 })])[0]
  assert.match(f.issue, /anonymous function on line 9/); assert.equal(f.category, 'complexity'); assert.equal(f.source, 'metrics'); assert.equal(f.line_number, 9)
  assert.equal(s(Array.from({ length: 50 }, () => mk({ complexity: 12 }))).length, 30) // capped
})

await t('score: weights, caps, floor, grades', () => {
  const F = (severity, n) => Array.from({ length: n }, () => ({ severity }))
  assert.equal(computeScore([]).value, 100)
  assert.equal(computeScore(F('low', 3)).value, 97)
  assert.equal(computeScore(F('low', 500)).value, 85)         // capped at 15
  assert.equal(computeScore(F('critical', 1)).value, 70)
  assert.equal(computeScore(F('critical', 1)).grade, 'Needs work')
  assert.equal(computeScore([...F('high', 2), ...F('medium', 1), ...F('low', 1)]).value, 100 - 16 - 3 - 1)
  assert.equal(computeScore([...F('critical', 5), ...F('high', 20), ...F('medium', 50), ...F('low', 99)]).value, 0)
  assert.equal(computeScore(F('low', 15)).grade, 'Good'); assert.equal(computeScore(F('low', 2)).grade, 'Excellent')
  assert.equal(computeScore([{ severity: 'info' }]).value, 100)
})

await t('the sample files in docs/samples give the numbers the test cases promise', async () => {
  const { readFileSync } = await import('node:fs')
  const sample = (name) => readFileSync(new URL(`../../docs/samples/${name}`, import.meta.url), 'utf8')
  const smelly = await computeMetrics({ code: sample('smelly.js'), language: 'javascript' })
  assert.equal(smelly.summary.functions, 1); assert.equal(smelly.summary.maxNesting, 7)
  assert.ok(smelly.smells.length >= 2) // too many parameters, too deeply nested, too long
  const messy = await computeMetrics({ code: sample('messy.js'), language: 'javascript' })
  assert.equal(messy.summary.functions, 2)
  const py = await computeMetrics({ code: sample('messy.py'), language: 'python' })
  assert.equal(py.summary.functions, 2)
})

await t('speed: 1000-line JS file measured fast', async () => {
  const code = Array.from({ length: 125 }, (_, i) => `function f${i}(a,b){ if(a&&b){ for(let i=0;i<a;i++){ b+=i } } else { return b } return a }`).join('\n').split('\n').flatMap((l) => [l, '', '', '', '', '', '', '']).slice(0, 1000).join('\n')
  const t0 = Date.now(); const { summary } = await computeMetrics({ code, language: 'javascript' }); const ms = Date.now() - t0
  console.log('   ms =', ms, 'functions =', summary.functions); assert.ok(ms < 3000)
})
