import { useEffect } from 'react'

export const APP_NAME = 'AI Code Review'

// Puts the page name in the browser tab, so tabs, history and screen readers say where you are
export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · ${APP_NAME}` : APP_NAME
  }, [title])
}
