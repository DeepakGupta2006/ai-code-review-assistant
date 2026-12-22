// Editor theme that matches the app palette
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
}
