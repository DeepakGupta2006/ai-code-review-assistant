// Every language the app can review. The ids match the server (server/src/lib/languages.js)
// and the language names of the Monaco code editor.
export const LANGUAGES = [
  { id: 'javascript', label: 'JavaScript', exts: ['.js', '.jsx', '.mjs', '.cjs'] },
  { id: 'typescript', label: 'TypeScript', exts: ['.ts', '.tsx'] },
  { id: 'python', label: 'Python', exts: ['.py'] },
  { id: 'java', label: 'Java', exts: ['.java'] },
  { id: 'c', label: 'C', exts: ['.c', '.h'] },
  { id: 'cpp', label: 'C++', exts: ['.cpp', '.cc', '.cxx', '.hpp', '.hh'] },
  { id: 'csharp', label: 'C#', exts: ['.cs'] },
  { id: 'go', label: 'Go', exts: ['.go'] },
  { id: 'php', label: 'PHP', exts: ['.php'] },
  { id: 'rust', label: 'Rust', exts: ['.rs'] },
]

export const LANGUAGE_NAME = Object.fromEntries(LANGUAGES.map((l) => [l.id, l.label]))
export const languageLabel = (id) => LANGUAGE_NAME[id] || id
export const ALLOWED_EXTENSIONS = LANGUAGES.flatMap((l) => l.exts)
