import { useSyncExternalStore } from 'react'

// Dark ("Midnight and Mint") or light ("Mint and Paper"). The choice is remembered in the browser.
const KEY = 'theme'
const listeners = new Set()

export const getTheme = () => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark')

export function setTheme(theme) {
  document.documentElement.dataset.theme = theme
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    // private mode: the choice just lasts until the page is closed
  }
  listeners.forEach((fn) => fn())
}

export function initTheme() {
  let theme = 'dark'
  try {
    if (localStorage.getItem(KEY) === 'light') theme = 'light'
  } catch {
    // keep dark
  }
  document.documentElement.dataset.theme = theme
}

const subscribe = (fn) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, getTheme, () => 'dark')
  return [theme, setTheme]
}
