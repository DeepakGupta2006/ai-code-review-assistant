// Editor themes that match the app palette (dark "midnight" and light "paper")
export function defineMidnight(monaco) {
  monaco.editor.defineTheme('midnight', {
    base: 'vs-dark',
    inherit: true,
    rules: [],
    colors: {
      'editor.background': '#131a2e',
      'editorLineNumber.foreground': '#93a0c4',
      'editor.lineHighlightBackground': '#1b2440',
    },
  })
  monaco.editor.defineTheme('paper', {
    base: 'vs',
    inherit: true,
    rules: [],
    colors: {
      'editor.background': '#ffffff',
      'editorLineNumber.foreground': '#4a5778',
      'editor.lineHighlightBackground': '#e6ebf5',
    },
  })
}

export const monacoTheme = (theme) => (theme === 'light' ? 'paper' : 'midnight')
