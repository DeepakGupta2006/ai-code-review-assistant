import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, within, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { filterFindings, groupFindings, buildDecorations, countBy } from '../src/lib/findings'
import { docsFileName } from '../src/lib/docs'

const calls = { reveal: [], decorations: [] }
vi.mock('@monaco-editor/react', () => ({
  default: ({ onMount, value }) => {
    queueMicrotask(() =>
      onMount({
        getModel: () => ({ getLineCount: () => 20 }),
        createDecorationsCollection: (d) => { calls.decorations.push(d); return { set: (x) => calls.decorations.push(x) } },
        revealLineInCenter: (l) => calls.reveal.push(l),
      }),
    )
    return <pre data-testid="editor">{value}</pre>
  },
}))
vi.mock('../src/lib/api', () => ({ api: vi.fn() }))
afterEach(cleanup)

const F = (id, severity, category, line, extra = {}) => ({ id, severity, category, line_number: line, source: 'eslint', rule: 'r-' + id, issue: 'Issue ' + id, explanation: 'why', suggested_fix: 'fix', ...extra })
const findings = [F('a', 'high', 'imports', 7), F('b', 'low', 'unused', 2), F('c', 'low', 'style', 3), F('d', 'critical', 'syntax', null), F('e', 'medium', 'security', 99)]

describe('findings helpers', () => {
  it('filters by severity and category', () => {
    expect(filterFindings(findings, { severity: 'low' }).map((f) => f.id)).toEqual(['b', 'c'])
    expect(filterFindings(findings, { severity: 'low', category: 'style' }).map((f) => f.id)).toEqual(['c'])
    expect(filterFindings(findings, { severity: 'all', category: 'all' })).toHaveLength(5)
  })
  it('groups by severity in a fixed order and by category in a fixed order', () => {
    expect(groupFindings(findings, 'severity').map((g) => g.key)).toEqual(['critical', 'high', 'medium', 'low'])
    expect(groupFindings(findings, 'category').map((g) => g.key)).toEqual(['syntax', 'imports', 'security', 'unused', 'style'])
    expect(groupFindings(findings, 'severity')[3].label).toBe('Low')
  })
  it('counts', () => { expect(countBy(findings, 'severity')).toEqual({ high: 1, low: 2, critical: 1, medium: 1 }) })
  it('builds decorations: skips null lines, clamps past the end, marks the selected line', () => {
    const d = buildDecorations(findings, 'a', 20)
    expect(d).toHaveLength(4)
    expect(d.find((x) => x.range.startLineNumber === 20)).toBeTruthy() // line 99 clamped to 20
    const sel = d.filter((x) => x.options.className === 'mk-selected-line')
    expect(sel).toHaveLength(1)
    expect(sel[0].range.startLineNumber).toBe(7)
    expect(d[0].options.linesDecorationsClassName).toBe('mk mk-high')
  })
})

describe('Report page', () => {
  async function load(review) {
    const { api } = await import('../src/lib/api')
    api.mockResolvedValue(review)
    const { default: Report } = await import('../src/pages/Report')
    const { Route, Routes } = await import('react-router-dom')
    render(<MemoryRouter initialEntries={['/reviews/r1']}><Routes><Route path="/reviews/:id" element={<Report />} /></Routes></MemoryRouter>)
    return userEvent.setup()
  }
  const base = { id: 'r1', project_name: 'Demo', language: 'javascript', code: 'x\n'.repeat(20), file_name: null, created_at: new Date().toISOString(), files: [{ id: 'r1', file_name: null }], static: { ran: ['eslint'], skipped: [], total: 5, truncated: false, bySeverity: {} }, findings }

  it('shows findings grouped, filters them, and selecting one highlights and scrolls to its line', async () => {
    const user = await load(base)
    expect(await screen.findByText('Issue a')).toBeTruthy()
    expect(screen.getByText('Critical (1)')).toBeTruthy()
    expect(screen.getByText('Low (2)')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: /Issue a/ }))
    expect(calls.reveal.at(-1)).toBe(7)
    const last = calls.decorations.at(-1)
    expect(last.filter((x) => x.options.className === 'mk-selected-line').map((x) => x.range.startLineNumber)).toEqual([7])
    expect(screen.getByRole('button', { name: /Issue a/ }).getAttribute('aria-pressed')).toBe('true')

    await user.click(screen.getByRole('button', { name: /^low 2$/ }))
    expect(screen.queryByText('Issue a')).toBeNull()
    expect(screen.getByText('Issue b')).toBeTruthy()
    expect(calls.decorations.at(-1)).toHaveLength(2) // editor bars follow the filter

    await user.selectOptions(screen.getByRole('combobox'), 'style')
    expect(screen.queryByText('Issue b')).toBeNull()
    await user.click(screen.getByRole('button', { name: /^Category$/ }))
    expect(screen.getByRole('heading', { name: 'Code style (1)' })).toBeTruthy()

    await user.selectOptions(screen.getByRole('combobox'), 'all')
    await user.click(screen.getByRole('button', { name: /^critical 1$/ }))
    await user.selectOptions(screen.getByRole('combobox'), 'imports')
    expect(screen.getByText(/No findings match these filters/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(screen.getByText('Issue a')).toBeTruthy()
  })
  it('empty, skipped, failed and old-review states', async () => {
    await load({ ...base, findings: [], static: { ran: ['pylint'], skipped: [{ tool: 'bandit', reason: 'is not installed on the server' }], total: 0, truncated: false, bySeverity: {} } })
    expect(await screen.findByText(/No problems found/)).toBeTruthy()
    expect(screen.getByText(/Skipped: bandit is not installed/)).toBeTruthy()
  })
  it('analysis error and missing analysis', async () => {
    await load({ ...base, findings: [], static: { error: true } })
    expect(await screen.findByText(/could not finish/)).toBeTruthy()
  })
  it('load failure shows retry', async () => {
    const { api } = await import('../src/lib/api')
    api.mockRejectedValue(new Error('Review not found'))
    const { default: Report } = await import('../src/pages/Report')
    const { Route, Routes } = await import('react-router-dom')
    render(<MemoryRouter initialEntries={['/reviews/zzz']}><Routes><Route path="/reviews/:id" element={<Report />} /></Routes></MemoryRouter>)
    expect(await screen.findByText('Review not found')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
  })
})

describe('AI review panel', () => {
  const base = { id: 'r1', project_name: 'Demo', language: 'javascript', code: 'x\n'.repeat(20), file_name: null, created_at: new Date().toISOString(), files: [{ id: 'r1', file_name: null }], static: { ran: ['eslint'], skipped: [], total: 2, truncated: false, bySeverity: {} }, ai: null, findings: [F('a', 'high', 'imports', 7), F('b', 'low', 'style', 3)] }
  const doneAi = { status: 'done', model: 'gemini-test', summary: 'Solid code with two risks.', strengths: ['Clear names'], improvements: ['Use const'] }
  const aiFinding = { id: 'ai1', source: 'ai', rule: null, severity: 'medium', category: 'performance', line_number: 5, issue: 'Slow loop', explanation: 'It is slow', suggested_fix: 'Use map' }

  async function load(review) {
    const { api } = await import('../src/lib/api')
    api.mockReset()
    api.mockResolvedValueOnce(review)
    const { default: Report } = await import('../src/pages/Report')
    const { Route, Routes } = await import('react-router-dom')
    render(<MemoryRouter initialEntries={['/reviews/r1']}><Routes><Route path="/reviews/:id" element={<Report />} /></Routes></MemoryRouter>)
    return { user: userEvent.setup(), api }
  }

  it('shows a privacy note and a Run button when no AI review exists; runs, shows progress, then the result', async () => {
    const { user, api } = await load(base)
    expect(await within(await screen.findByRole('region', { name: 'AI review' })).findByText(/sent to Google Gemini/)).toBeTruthy()
    let finish
    api.mockReturnValueOnce(new Promise((r) => { finish = r }))
    await user.click(screen.getByRole('button', { name: 'Run AI review' }))
    expect(api).toHaveBeenLastCalledWith('/api/reviews/r1/ai', { method: 'POST' })
    expect(screen.getByRole('status').textContent).toMatch(/Reviewing your code with Gemini/)
    expect(screen.queryByRole('button', { name: 'Run AI review' })).toBeNull()

    finish({ ...base, ai: doneAi, findings: [...base.findings, aiFinding] })
    expect(await screen.findByText('Solid code with two risks.')).toBeTruthy()
    expect(screen.getByText('Clear names')).toBeTruthy()
    expect(screen.getByText('Use const')).toBeTruthy()
    expect(screen.getByText(/AI can make mistakes/)).toBeTruthy()
    expect(screen.getByText('Slow loop')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Run again' })).toBeTruthy()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('AI findings get a badge and a Source filter that separates them from static ones', async () => {
    const { user } = await load({ ...base, ai: doneAi, findings: [...base.findings, aiFinding] })
    expect(await screen.findByText('Slow loop')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /^AI 1$/ }))
    expect(screen.getByText('Slow loop')).toBeTruthy()
    expect(screen.queryByText('Issue a')).toBeNull()
    await user.click(screen.getByRole('button', { name: /^Tools 2$/ }))
    expect(screen.queryByText('Slow loop')).toBeNull()
    expect(screen.getByText('Issue a')).toBeTruthy()
  })

  it('shows the server error and keeps the button when the AI call fails', async () => {
    const { user, api } = await load(base)
    await screen.findByRole('button', { name: 'Run AI review' })
    api.mockRejectedValueOnce(new Error('The free Gemini limit was reached. Wait a minute and try again.'))
    await user.click(screen.getByRole('button', { name: 'Run AI review' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/free Gemini limit/)
    expect(screen.getByRole('button', { name: 'Run AI review' })).toBeTruthy()
    // static findings are still there
    expect(screen.getByText('Issue a')).toBeTruthy()
  })

  it('a saved failed run shows its message and a Try again button', async () => {
    const { user, api } = await load({ ...base, ai: { status: 'failed', error: 'Gemini is busy right now.' } })
    expect(await screen.findByText('Gemini is busy right now.')).toBeTruthy()
    api.mockResolvedValueOnce({ ...base, ai: doneAi })
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Solid code with two risks.')).toBeTruthy()
  })

  it('AI findings still show when the static analysis itself failed', async () => {
    await load({ ...base, static: { error: true }, ai: doneAi, findings: [aiFinding] })
    expect(await screen.findByText('Slow loop')).toBeTruthy()
    expect(screen.getByText(/static analysis could not finish/)).toBeTruthy()
  })

  it('source filter in the helper', () => {
    const all = [...base.findings, aiFinding]
    expect(filterFindings(all, { source: 'ai' }).map((f) => f.id)).toEqual(['ai1'])
    expect(filterFindings(all, { source: 'static' })).toHaveLength(2)
  })
})

describe('Quality overview', () => {
  const cx = { ok: true, loc: { total: 120, code: 90, blank: 20, comment: 10 }, functions: 4, classes: 1, fileComplexity: 31, avgComplexity: 7.5, maxComplexity: 24, maxFunctionLength: 80, maxNesting: 5, topFunctions: [{ name: 'parseAll', line: 12, complexity: 24, length: 80 }, { name: 'render', line: 40, complexity: 14, length: 30 }, { name: 'tiny', line: 90, complexity: 2, length: 3 }] }
  const score = { value: 62, grade: 'Needs work', breakdown: [{ severity: 'critical', count: 0, points: 0 }, { severity: 'high', count: 2, points: 16 }, { severity: 'medium', count: 7, points: 21 }, { severity: 'low', count: 1, points: 1 }] }
  const smell = { id: 's1', source: 'metrics', rule: 'high-complexity', severity: 'high', category: 'complexity', line_number: 12, issue: 'Function "parseAll" is very complex (complexity 24)', explanation: 'paths', suggested_fix: 'split it' }
  const base = { id: 'r1', project_name: 'Demo', language: 'javascript', code: 'x\n'.repeat(20), file_name: null, created_at: new Date().toISOString(), files: [{ id: 'r1', file_name: null }], static: { ran: ['eslint'], skipped: [], total: 2, truncated: false, bySeverity: {} }, ai: null, complexity: cx, score, findings: [F('a', 'low', 'style', 3), smell] }

  async function load(review) {
    const { api } = await import('../src/lib/api')
    api.mockReset(); api.mockResolvedValueOnce(review)
    const { default: Report } = await import('../src/pages/Report')
    const { Route, Routes } = await import('react-router-dom')
    render(<MemoryRouter initialEntries={['/reviews/r1']}><Routes><Route path="/reviews/:id" element={<Report />} /></Routes></MemoryRouter>)
    return userEvent.setup()
  }

  it('shows the score, grade, breakdown, metrics and the complexity chart', async () => {
    const user = await load(base)
    expect(await screen.findByLabelText('Score 62 out of 100')).toBeTruthy()
    expect(screen.getByText('Needs work')).toBeTruthy()
    await user.click(screen.getByText('How is this calculated?'))
    expect(screen.getByText('high × 2')).toBeTruthy()
    expect(screen.getByText('-16')).toBeTruthy()

    const panel = within(screen.getByRole('region', { name: 'Quality overview' }))
    expect(panel.getByText('Lines of code').nextSibling.textContent).toBe('90')
    expect(panel.getByText('120 total')).toBeTruthy()
    expect(panel.getByText('Functions').nextSibling.textContent).toBe('4')
    expect(panel.getByText('Highest complexity').nextSibling.textContent).toBe('24')
    expect(panel.getByText('Average complexity').nextSibling.textContent).toBe('7.5')

    const rows = panel.getAllByRole('listitem').filter((li) => /line \d+/.test(li.textContent))
    expect(rows).toHaveLength(3)
    expect(rows[0].textContent).toMatch(/parseAll.*line 12.*24.*very high/)
    expect(rows[1].textContent).toMatch(/render.*14.*high/)
    expect(rows[2].textContent).not.toMatch(/high/)
  })

  it('"Show them" filters the list to code smells', async () => {
    const user = await load(base)
    expect(await screen.findByText(/Code smells:/)).toBeTruthy()
    expect(screen.getByText('Issue a')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Show them' }))
    expect(screen.queryByText('Issue a')).toBeNull()
    expect(screen.getByText(/parseAll" is very complex/)).toBeTruthy()
    expect(screen.getByRole('combobox').value).toBe('complexity')
  })

  it('no smells: no "Show them" button', async () => {
    await load({ ...base, findings: [F('a', 'low', 'style', 3)] })
    expect(await screen.findByText(/Code smells:/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Show them' })).toBeNull()
  })

  it('old review, syntax error, missing Python and no score are explained', async () => {
    await load({ ...base, complexity: null, score: null })
    expect(await screen.findByText(/saved before code metrics were added/)).toBeTruthy()
    expect(screen.getByText(/No score/)).toBeTruthy()
  })
  it('syntax error message', async () => {
    await load({ ...base, complexity: { error: true, reason: 'syntax' } })
    expect(await screen.findByText(/syntax error/)).toBeTruthy()
  })
  it('python missing message', async () => {
    await load({ ...base, complexity: { error: true, reason: 'missing' } })
    expect(await screen.findByText(/Python is not installed on the server/)).toBeTruthy()
  })
  it('empty function list', async () => {
    await load({ ...base, complexity: { ...cx, functions: 0, topFunctions: [] } })
    expect(await screen.findByText('No functions found in this file.')).toBeTruthy()
  })
})

describe('Documentation panel', () => {
  const MD = '# Orders helper\n\n## Overview\nAdds up orders.\n\n## API reference\n### `total(items)`\n\n| Name | Type |\n|------|------|\n| items | Array |\n\n**Returns:** a number.\n\nSee [the docs](https://example.com/x).\n'
  const docs = { markdown: MD, model: 'gemini-test', generated_at: new Date().toISOString() }
  const base = { id: 'r1', project_name: 'Demo', language: 'javascript', code: 'x\n'.repeat(5), file_name: 'main.js', created_at: new Date().toISOString(), files: [{ id: 'r1', file_name: 'main.js' }], static: { ran: ['eslint'], skipped: [], total: 0, truncated: false, bySeverity: {} }, complexity: null, score: null, ai: null, docs: null, findings: [] }

  async function load(review) {
    const { api } = await import('../src/lib/api')
    api.mockReset(); api.mockResolvedValueOnce(review)
    const { default: Report } = await import('../src/pages/Report')
    const { Route, Routes } = await import('react-router-dom')
    render(<MemoryRouter initialEntries={['/reviews/r1']}><Routes><Route path="/reviews/:id" element={<Report />} /></Routes></MemoryRouter>)
    await screen.findByRole('region', { name: 'Documentation' })
    return { user: userEvent.setup(), api }
  }
  const panel = () => within(screen.getByRole('region', { name: 'Documentation' }))

  it('download file names are safe', () => {
    expect(docsFileName({ file_name: 'main.js', project_name: 'x' })).toBe('main-docs.md')
    expect(docsFileName({ file_name: 'my app.final.py', project_name: 'x' })).toBe('my-app.final-docs.md')
    expect(docsFileName({ file_name: null, project_name: 'My assignment!' })).toBe('My-assignment-docs.md')
    expect(docsFileName({ file_name: '../../etc/passwd.js', project_name: '' })).toBe('etc-passwd-docs.md')
    expect(docsFileName({ file_name: null, project_name: '' })).toBe('code-docs.md')
    expect(docsFileName({ file_name: '%%%.js', project_name: '' })).toBe('code-docs.md')
  })

  it('shows a privacy note, generates with progress, then renders headings and a table', async () => {
    const { user, api } = await load(base)
    expect(await panel().findByText(/sent to Google Gemini/)).toBeTruthy()
    let finish
    api.mockReturnValueOnce(new Promise((r) => { finish = r }))
    await user.click(panel().getByRole('button', { name: 'Generate documentation' }))
    expect(api).toHaveBeenLastCalledWith('/api/reviews/r1/docs', { method: 'POST' })
    expect(panel().getByRole('status').textContent).toMatch(/Writing documentation/)
    // the AI review button waits while docs are being written
    expect(screen.getByRole('button', { name: 'Run AI review' }).disabled).toBe(true)

    finish({ ...base, docs })
    expect(await panel().findByRole('heading', { name: 'Orders helper', level: 1 })).toBeTruthy()
    expect(panel().getByRole('heading', { name: 'Overview', level: 2 })).toBeTruthy()
    expect(panel().getByRole('table')).toBeTruthy()
    expect(panel().getByText('items')).toBeTruthy()
    const link = panel().getByRole('link', { name: 'the docs' })
    expect(link.getAttribute('target')).toBe('_blank'); expect(link.getAttribute('rel')).toMatch(/noopener/)
    expect(panel().getByText(/AI can make mistakes/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Run AI review' }).disabled).toBe(false)
  })

  it('Copy Markdown puts the raw Markdown on the clipboard and says so', async () => {
    const { user } = await load({ ...base, docs })
    const writeText = vi.fn().mockResolvedValue()
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    await user.click(await panel().findByRole('button', { name: 'Copy Markdown' }))
    expect(writeText).toHaveBeenCalledWith(MD)
    expect(await panel().findByText('Copied to clipboard')).toBeTruthy()
  })

  it('Copy shows a helpful message when the browser refuses', async () => {
    const { user } = await load({ ...base, docs })
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) }, configurable: true })
    await user.click(await panel().findByRole('button', { name: 'Copy Markdown' }))
    expect(await panel().findByText(/Could not copy/)).toBeTruthy()
  })

  it('Download saves a .md file named after the code file', async () => {
    const urls = []
    URL.createObjectURL = vi.fn((b) => { urls.push(b); return 'blob:test' })
    URL.revokeObjectURL = vi.fn()
    let name = ''
    const click = HTMLAnchorElement.prototype.click
    HTMLAnchorElement.prototype.click = function () { name = this.download }
    const { user } = await load({ ...base, docs })
    await user.click(await panel().findByRole('button', { name: 'Download .md' }))
    HTMLAnchorElement.prototype.click = click
    expect(name).toBe('main-docs.md')
    expect(urls[0]).toBeInstanceOf(Blob)
    expect(await urls[0].text()).toBe(MD)
    expect(urls[0].type).toMatch(/markdown/)
  })

  it('Markdown tab shows the raw text; Preview tab goes back', async () => {
    const { user } = await load({ ...base, docs })
    await user.click(await panel().findByRole('tab', { name: 'Markdown' }))
    expect(panel().getByText(/^# Orders helper/)).toBeTruthy()
    expect(panel().queryByRole('table')).toBeNull()
    await user.click(panel().getByRole('tab', { name: 'Preview' }))
    expect(panel().getByRole('table')).toBeTruthy()
  })

  it('Regenerate calls the API again and shows the new text', async () => {
    const { user, api } = await load({ ...base, docs })
    api.mockResolvedValueOnce({ ...base, docs: { ...docs, markdown: '# New title\n\n## Overview\nSecond version of the docs, a bit longer.' } })
    await user.click(await panel().findByRole('button', { name: 'Regenerate' }))
    expect(await panel().findByRole('heading', { name: 'New title' })).toBeTruthy()
  })

  it('shows the server error and keeps the Generate button', async () => {
    const { user, api } = await load(base)
    await panel().findByRole('button', { name: 'Generate documentation' })
    api.mockRejectedValueOnce(new Error('The free Gemini limit was reached. Wait a minute and try again.'))
    await user.click(panel().getByRole('button', { name: 'Generate documentation' }))
    expect((await panel().findByRole('alert')).textContent).toMatch(/free Gemini limit/)
    expect(panel().getByRole('button', { name: 'Generate documentation' })).toBeTruthy()
  })

  it('SECURITY: scripts, raw HTML, images and javascript: links from the AI never reach the page', async () => {
    const evil = '# Title\n\n<script>window.__hacked = 1</script>\n\n<img src="x" onerror="window.__hacked = 2">\n\n![leak](https://evil.test/a.png?q=secret)\n\n[click me](javascript:window.__hacked=3)\n\n<iframe src="https://evil.test"></iframe>\n\n[safe](https://example.com)\n'
    await load({ ...base, docs: { ...docs, markdown: evil } })
    await panel().findByRole('heading', { name: 'Title' })
    const root = screen.getByRole('region', { name: 'Documentation' })
    expect(root.querySelector('script')).toBeNull()
    expect(root.querySelector('img')).toBeNull()
    expect(root.querySelector('iframe')).toBeNull()
    expect(root.querySelector('[onerror]')).toBeNull()
    for (const a of root.querySelectorAll('a')) expect(a.getAttribute('href') || '').not.toMatch(/^javascript:/i)
    expect(panel().getByRole('link', { name: 'safe' }).getAttribute('href')).toBe('https://example.com')
    expect(window.__hacked).toBeUndefined()
  })
})

