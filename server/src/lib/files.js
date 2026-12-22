import { MAX_LINES } from './schemas.js'

export const LANG_BY_EXT = { '.js': 'javascript', '.jsx': 'javascript', '.py': 'python' }

export function extOf(name) {
  const i = name.lastIndexOf('.')
  return i === -1 ? '' : name.slice(i).toLowerCase()
}

// Browsers send names as latin1 bytes; convert back to UTF-8 and drop any folder path
export function fixName(raw) {
  const name = Buffer.from(raw, 'latin1').toString('utf8')
  return name.split(/[\\/]/).pop().slice(0, 120)
}

// Check every uploaded file. Returns { error } or { files: [{ file_name, language, code }] }
export function validateFiles(files) {
  if (!files || files.length === 0) return { error: 'Please choose at least one file' }
  const out = []
  for (const f of files) {
    const name = fixName(f.originalname)
    if (f.size === 0) return { error: `"${name}" is empty` }
    if (f.buffer.includes(0)) return { error: `"${name}" is not a text file` }
    const code = f.buffer.toString('utf8')
    if (code.trim() === '') return { error: `"${name}" is empty` }
    if (code.split('\n').length > MAX_LINES) {
      return { error: `"${name}" is too long (max ${MAX_LINES} lines)` }
    }
    out.push({ file_name: name, language: LANG_BY_EXT[extOf(name)], code })
  }
  return { files: out }
}
