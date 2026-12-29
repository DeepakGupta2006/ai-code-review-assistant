// Every language the app can review. One place, so the API, the upload check, the history filter
// and the AI prompt always agree.
//   engine 'js'       = ESLint + Prettier (JavaScript)
//   engine 'ts'       = ESLint with the TypeScript parser + Prettier
//   engine 'python'   = Pylint + Bandit
//   engine 'generic'  = built-in rules and metrics (plus cppcheck for C and C++)
export const LANGUAGES = {
  javascript: { label: 'JavaScript', exts: ['.js', '.jsx', '.mjs', '.cjs'], file: 'submission.js', engine: 'js' },
  typescript: { label: 'TypeScript', exts: ['.ts', '.tsx'], file: 'submission.ts', engine: 'ts' },
  python: { label: 'Python', exts: ['.py'], file: 'submission.py', engine: 'python' },
  java: { label: 'Java', exts: ['.java'], file: 'Submission.java', engine: 'generic' },
  c: { label: 'C', exts: ['.c', '.h'], file: 'submission.c', engine: 'generic' },
  cpp: { label: 'C++', exts: ['.cpp', '.cc', '.cxx', '.hpp', '.hh'], file: 'submission.cpp', engine: 'generic' },
  csharp: { label: 'C#', exts: ['.cs'], file: 'submission.cs', engine: 'generic' },
  go: { label: 'Go', exts: ['.go'], file: 'submission.go', engine: 'generic' },
  php: { label: 'PHP', exts: ['.php'], file: 'submission.php', engine: 'generic' },
  rust: { label: 'Rust', exts: ['.rs'], file: 'submission.rs', engine: 'generic' },
}

export const LANGUAGE_IDS = Object.keys(LANGUAGES)

export const LANG_BY_EXT = Object.fromEntries(
  Object.entries(LANGUAGES).flatMap(([id, l]) => l.exts.map((ext) => [ext, id])),
)

export const ALLOWED_EXTENSIONS = Object.keys(LANG_BY_EXT)
export const languageLabel = (id) => LANGUAGES[id]?.label || id
