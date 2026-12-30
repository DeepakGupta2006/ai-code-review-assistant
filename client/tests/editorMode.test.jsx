import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEditorFallback, lineBars } from '../src/lib/editorMode'
import { PlainCodeInput, PlainCodeView } from '../src/components/PlainCode'

afterEach(() => { cleanup(); vi.useRealTimers(); delete window.matchMedia })

const phone = (yes) => { window.matchMedia = () => ({ matches: yes }) }

function Probe({ wait }) {
  const { plain, markLoaded } = useEditorFallback(wait)
  return (<div><p>{plain ? 'plain' : 'monaco'}</p><button onClick={markLoaded}>loaded</button></div>)
}

describe('editor fallback', () => {
  it('uses the simple version on a phone straight away', () => {
    phone(true); render(<Probe />)
    expect(screen.getByText('plain')).toBeTruthy()
  })
  it('keeps the real editor on a desktop, and switches if it has not loaded in time', () => {
    phone(false); vi.useFakeTimers(); render(<Probe wait={1000} />)
    expect(screen.getByText('monaco')).toBeTruthy()
    act(() => { vi.advanceTimersByTime(1001) })
    expect(screen.getByText('plain')).toBeTruthy()
  })
  it('stays on the real editor once it has loaded', () => {
    phone(false); vi.useFakeTimers(); render(<Probe wait={1000} />)
    act(() => { screen.getByText('loaded').click() })
    act(() => { vi.advanceTimersByTime(5000) })
    expect(screen.getByText('monaco')).toBeTruthy()
  })
  it('works where matchMedia does not exist', () => {
    render(<Probe />)
    expect(screen.getByText('monaco')).toBeTruthy()
  })
})

describe('simple code input and viewer', () => {
  it('the text box edits the code', async () => {
    const onChange = vi.fn(); const user = userEvent.setup()
    render(<PlainCodeInput value="" onChange={onChange} />)
    await user.type(screen.getByLabelText('Code'), 'a')
    expect(onChange).toHaveBeenCalledWith('a')
  })
  it('the viewer shows numbered lines, marks lines with findings and highlights the selected one', () => {
    const findings = [{ id: 'a', severity: 'low', line_number: 1 }, { id: 'b', severity: 'critical', line_number: 1 }, { id: 'c', severity: 'medium', line_number: 3 }, { id: 'd', severity: 'high', line_number: null }]
    const { container } = render(<PlainCodeView code={'one\ntwo\nthree'} findings={findings} selected={findings[2]} />)
    expect(screen.getByText('three')).toBeTruthy(); expect(screen.getByText('2')).toBeTruthy()
    expect(container.querySelectorAll('.mk-high').length).toBe(1)
    expect(container.querySelectorAll('.mk-medium').length).toBe(1)
    expect(container.querySelectorAll('.mk-selected-line').length).toBe(1)
    expect(container.querySelector('.mk-selected-line').textContent).toContain('three')
  })
  it('lineBars keeps the worst severity and clamps lines', () => {
    const m = lineBars([{ severity: 'low', line_number: 2 }, { severity: 'high', line_number: 2 }, { severity: 'low', line_number: 99 }], 3)
    expect(m.get(2)).toBe('mk-high'); expect(m.get(3)).toBe('mk-low'); expect(m.size).toBe(2)
  })
  it('shows code as plain text, never as HTML', () => {
    const { container } = render(<PlainCodeView code={'<img src=x onerror=alert(1)>'} findings={[]} selected={null} />)
    expect(container.querySelector('img')).toBeNull()
    expect(container.textContent).toContain('<img src=x')
  })
})
