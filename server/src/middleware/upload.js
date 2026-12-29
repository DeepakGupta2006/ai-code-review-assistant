import multer from 'multer'
import { LANG_BY_EXT, extOf, fixName } from '../lib/files.js'

export const MAX_FILES = 5
export const MAX_FILE_BYTES = 200 * 1024

class UploadError extends Error {}

const uploader = multer({
  storage: multer.memoryStorage(), // files stay in memory, nothing is written to disk
  limits: { fileSize: MAX_FILE_BYTES, files: MAX_FILES },
  fileFilter(req, file, cb) {
    const name = fixName(file.originalname)
    if (!LANG_BY_EXT[extOf(name)]) {
      return cb(new UploadError(`"${name}" is not allowed. Upload source code files only (for example .js, .ts, .py, .java, .c, .cpp, .cs, .go, .php or .rs)`))
    }
    cb(null, true)
  },
}).array('files', MAX_FILES)

export function handleUpload(req, res, next) {
  uploader(req, res, (err) => {
    if (!err) return next()
    if (err instanceof UploadError) return res.status(400).json({ error: err.message })
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: `A file is too large. The limit is ${MAX_FILE_BYTES / 1024} KB per file` })
    }
    if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({ error: `You can upload at most ${MAX_FILES} files` })
    }
    console.error(err)
    res.status(400).json({ error: 'Upload failed' })
  })
}
