// Editor themes that match the app palette (dark "midnight" = the Seaside and Sand colours, and light "paper")
export function defineMidnight(monaco) {
  monaco.editor.defineTheme('midnight', {
    base: 'vs-dark',
    inherit: true,
    rules: [],
    colors: {
      'editor.background': '#123033',
      'editorLineNumber.foreground': '#b4cdc6',
      'editor.lineHighlightBackground': '#1c4144',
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
