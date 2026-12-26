export const DEFAULT_NAME = 'Untitled review'
const LANGUAGE_NAME = { javascript: 'JavaScript', python: 'Python' }

// A useful name for a review. Pasted code has no project name, so fall back to the file name,
// and then to something like "Python snippet" instead of a wall of "Untitled review".
export function reviewTitle({ project_name, file_name, language }) {
  const name = (project_name || '').trim()
  if (name && name !== DEFAULT_NAME) return name
  if (file_name) return file_name
  return `${LANGUAGE_NAME[language] || 'Code'} snippet`
}
