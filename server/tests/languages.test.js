import { it, describe } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { LANGUAGES, LANGUAGE_IDS, LANG_BY_EXT, ALLOWED_EXTENSIONS, languageLabel } from '../src/lib/languages.js'
import { computeMetrics } from '../src/metrics/index.js'
import { runPatterns } from '../src/analysis/patterns.js'
import { parseCppcheck } from '../src/analysis/cppcheck.js'
import { analyze } from '../src/analysis/index.js'

const sample = (name) => fs.readFileSync(new URL(`../../docs/samples/${name}`, import.meta.url), 'utf8')
const rules = async (code, lang) => (await runPatterns(code, lang)).map((f) => f.rule)
const metrics = async (code, language) => (await computeMetrics({ code, language })).summary

describe('language registry', () => {
  it('has the ten supported languages', () => {
    assert.deepEqual([...LANGUAGE_IDS].sort(), ['c', 'cpp', 'csharp', 'go', 'java', 'javascript', 'php', 'python', 'rust', 'typescript'])
    assert.equal(languageLabel('cpp'), 'C++'); assert.equal(languageLabel('csharp'), 'C#')
  })
  it('maps file extensions to languages', () => {
    const want = { 'a.ts': 'typescript', 'a.tsx': 'typescript', 'A.java': 'java', 'a.c': 'c', 'a.cpp': 'cpp', 'a.cs': 'csharp', 'a.go': 'go', 'a.php': 'php', 'a.rs': 'rust', 'a.py': 'python', 'a.js': 'javascript' }
    for (const [file, lang] of Object.entries(want)) assert.equal(LANG_BY_EXT[file.slice(file.lastIndexOf('.'))], lang, file)
    assert.ok(!ALLOWED_EXTENSIONS.includes('.txt'))
  })
})

describe('metrics for the built-in engines', () => {
  const cases = {
    java: ['public class A { int f(int a){ if(a>1 && a<9){return 1;} return 2; } }', 3],
    c: ['int f(int a) { if (a > 1) { return 1; } return 2; }\n', 2],
    cpp: ['class A { public: int f(int a) { for (int i=0;i<a;i++) { if (i) a--; } return a; } };', 3],
    csharp: ['class A { int F(int a) { if (a > 1 || a < 0) { return 1; } return 2; } }', 3],
    go: ['package main\nfunc f(a int) int {\n if a > 1 {\n  return 1\n }\n return 2\n}\n', 2],
    php: ['<?php\nfunction f($a) { if ($a > 1) { return 1; } return 2; }\n', 2],
    rust: ['fn f(a: i32) -> i32 {\n if a > 1 { return 1; }\n 2\n}\n', 2],
    typescript: ['export function f(a: number): number { if (a > 1) { return 1 } return 2 }\n', 2],
  }
  for (const [lang, [code, complexity]] of Object.entries(cases)) {
    it(`${lang}: finds the function and its complexity`, async () => {
      const m = await metrics(code, lang)
      assert.equal(m.ok, true); assert.equal(m.functions, 1); assert.equal(m.maxComplexity, complexity)
    })
  }
  it('brackets that never close make the metrics fail with reason syntax', async () => {
    for (const lang of ['java', 'c', 'cpp', 'csharp', 'go', 'php', 'rust']) {
      await assert.rejects(metrics('int f( { if (x) {\n', lang), (e) => e.reason === 'syntax', lang)
    }
  })
  it('braces inside strings and comments are ignored', async () => {
    const m = await metrics('public class A { String s = "{{{"; // }}}\n int f() { return 1; } }', 'java')
    assert.equal(m.ok, true); assert.equal(m.functions, 1)
  })
  it('every sample file is measured', async () => {
    for (const [file, lang] of [['messy.ts', 'typescript'], ['Messy.java', 'java'], ['messy.c', 'c'], ['messy.cpp', 'cpp'], ['Messy.cs', 'csharp'], ['messy.go', 'go'], ['messy.php', 'php'], ['messy.rs', 'rust']]) {
      const m = await metrics(sample(file), lang)
      assert.equal(m.ok, true, file); assert.ok(m.functions >= 2, file)
    }
  })
})

describe('built-in rules', () => {
  const bad = [
    ['c', 'int main(){ char b[8]; gets(b); return 0; }', 'gets-unsafe'],
    ['cpp', 'void f(){ char b[8]; strcpy(b, "x"); }', null],
    ['java', 'class A { void f() { try { x(); } catch (Exception e) {} } }', 'empty-catch'],
    ['java', 'class A { String password = "hunter2hunter2"; }', 'hardcoded-secret'],
  ]
  for (const [lang, code, rule] of bad) {
    it(`${lang}: flags ${rule || 'a risky call'}`, async () => {
      const found = await runPatterns(code, lang)
      assert.ok(found.length > 0)
      if (rule) assert.ok(found.some((f) => f.rule === rule), JSON.stringify(found.map((f) => f.rule)))
      assert.ok(found.every((f) => f.source === 'builtin' && f.severity && f.issue))
    })
  }
  it('clean code gives no findings', async () => {
    assert.deepEqual(await rules('package main\nfunc add(a, b int) int {\n return a + b\n}\n', 'go'), [])
    assert.deepEqual(await rules('int add(int a, int b) { return a + b; }\n', 'c'), [])
  })
  it('a risky call that is only inside a comment or string is not reported', async () => {
    assert.ok(!(await rules('// gets(b);\nint f() { const char *s = "gets(x)"; return 0; }\n', 'c')).includes('gets-unsafe'))
  })
  it('an unbalanced file gets a critical syntax-error', async () => {
    const f = await runPatterns('public class A { void f() {\n', 'java')
    assert.ok(f.some((x) => x.rule === 'syntax-error' && x.severity === 'critical'))
  })
  it('sample files produce findings in every language', async () => {
    for (const [file, lang] of [['Messy.java', 'java'], ['messy.c', 'c'], ['messy.cpp', 'cpp'], ['Messy.cs', 'csharp'], ['messy.go', 'go'], ['messy.php', 'php'], ['messy.rs', 'rust']]) {
      assert.ok((await runPatterns(sample(file), lang)).length >= 3, file)
    }
  })
})

describe('cppcheck output', () => {
  it('parses lines and maps severities', () => {
    const out = parseCppcheck('3|error|nullPointer|Null pointer dereference\n7|style|unusedVariable|Unused variable: x\nnoise line\n')
    assert.equal(out.length, 2)
    assert.equal(out[0].severity, 'critical'); assert.equal(out[0].line_number, 3); assert.equal(out[0].source, 'cppcheck')
    assert.ok(['low', 'medium'].includes(out[1].severity))
  })
  it('ignores empty output', () => assert.deepEqual(parseCppcheck(''), []))
})

describe('full analysis', () => {
  it('runs for every language and never crashes when a tool is missing', async () => {
    for (const lang of LANGUAGE_IDS) {
      const out = await analyze({ code: lang === 'python' ? 'print(1)\n' : 'int x = 1;\n', language: lang })
      assert.ok(Array.isArray(out.ran) && Array.isArray(out.skipped) && Array.isArray(out.findings), lang)
    }
  }, 120000)
  it('C reports built-in rules and either cppcheck or a skip note', async () => {
    const out = await analyze({ code: sample('messy.c'), language: 'c' })
    assert.ok(out.ran.length > 0)
    assert.ok(out.findings.some((f) => f.source === 'builtin'))
  }, 60000)
})
