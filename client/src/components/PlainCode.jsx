import { useEffect, useRef } from 'react'
import { lineBars } from '../lib/editorMode'

// Simple replacement for the code editor on small screens or when the editor cannot load

export function PlainCodeInput({ value, onChange }) {
  return (
    <textarea
      aria-label="Code"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      rows={16}
      spellCheck={false}
      autoCapitalize="off"
      autoCorrect="off"
      wrap="off"
      placeholder="Paste your code here"
      className="block w-full resize-y bg-raised p-3 font-mono text-sm text-ink outline-none"
    />
  )
}

export function PlainCodeView({ code, findings, selected }) {
  const lines = code.split('\n')
  const bars = lineBars(findings, lines.length)
  const selectedRef = useRef(null)

  useEffect(() => {
    selectedRef.current?.scrollIntoView?.({ block: 'center' })
  }, [selected])

  return (
    <div role="region" aria-label="Code" tabIndex={0} className="max-h-[70vh] overflow-auto bg-raised py-2 font-mono text-xs">
      {lines.map((text, i) => {
        const n = i + 1
        const isSelected = selected?.line_number === n
        return (
          <div key={n} ref={isSelected ? selectedRef : null} className={`flex min-w-max ${isSelected ? 'mk-selected-line' : ''}`}>
            <span className={`mk ${bars.get(n) || ''} mr-1 shrink-0`} style={bars.has(n) ? undefined : { background: 'transparent' }} aria-hidden="true" />
            <span className="w-10 shrink-0 select-none pr-2 text-right text-muted">{n}</span>
            <code className="whitespace-pre pr-3">{text || ' '}</code>
          </div>
        )
      })}
    </div>
  )
}
