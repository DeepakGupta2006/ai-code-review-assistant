import { useEffect, useState } from 'react'

// The code editor (Monaco) is big and made for desktop keyboards. On a phone, or when it cannot load
// in time (slow network, blocked CDN), a simple text box or code list is used instead, so the page always works.
const WAIT_MS = 8000

export const isSmallScreen = () =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 767px)').matches

export function useEditorFallback(wait = WAIT_MS) {
  const [small] = useState(isSmallScreen)
  const [loaded, setLoaded] = useState(false)
  const [timedOut, setTimedOut] = useState(false)

  useEffect(() => {
    if (small || loaded) return undefined
    const t = setTimeout(() => setTimedOut(true), wait)
    return () => clearTimeout(t)
  }, [small, loaded, wait])

  return { plain: small || (timedOut && !loaded), markLoaded: () => setLoaded(true) }
}

// Highest severity per line, for the coloured bars in the simple code list
const WEIGHT = { critical: 4, high: 3, medium: 2, low: 1, info: 1 }
const BAR = { critical: 'mk-high', high: 'mk-high', medium: 'mk-medium', low: 'mk-low', info: 'mk-low' }
export function lineBars(findings, lineCount) {
  const best = new Map()
  for (const f of findings) {
    if (!f.line_number) continue
    const line = Math.min(Math.max(f.line_number, 1), lineCount)
    if ((WEIGHT[f.severity] || 1) > (WEIGHT[best.get(line)] || 0)) best.set(line, f.severity)
  }
  return new Map([...best].map(([line, sev]) => [line, BAR[sev] || 'mk-low']))
}
