import { ALLOWED_EXTENSIONS as ALLOWED } from '../lib/languages'

const ACCEPT = ALLOWED.join(',')
const MAX_FILES = 5
const MAX_BYTES = 200 * 1024

export default function FileUpload({ files, setFiles, setMessage }) {
  function addFiles(list) {
    const next = [...files]
    const problems = []
    for (const f of list) {
      const ext = f.name.includes('.') ? f.name.slice(f.name.lastIndexOf('.')).toLowerCase() : ''
      if (!ALLOWED.includes(ext)) problems.push(`"${f.name}" is not allowed. Use a source code file such as .js, .ts, .py, .java, .c, .cpp, .cs, .go, .php or .rs.`)
      else if (f.size === 0) problems.push(`"${f.name}" is empty.`)
      else if (f.size > MAX_BYTES) problems.push(`"${f.name}" is bigger than 200 KB.`)
      else if (next.some((x) => x.name === f.name && x.size === f.size)) continue
      else if (next.length >= MAX_FILES) {
        problems.push(`You can upload at most ${MAX_FILES} files.`)
        break
      } else next.push(f)
    }
    setFiles(next)
    setMessage(problems.join(' '))
  }

  return (
    <div className="space-y-3">
      <label
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          addFiles([...e.dataTransfer.files])
        }}
        className="block cursor-pointer rounded-md border border-dashed border-line p-10 text-center text-muted hover:bg-surface"
      >
        Drag files here or click to choose
        <span className="mt-1 block text-xs">JavaScript, TypeScript, Python, Java, C, C++, C#, Go, PHP or Rust · up to {MAX_FILES} files · 200 KB each</span>
        <input
          type="file"
          multiple
          accept={ACCEPT}
          className="hidden"
          onChange={(e) => {
            addFiles([...e.target.files])
            e.target.value = ''
          }}
        />
      </label>
      {files.length > 0 && (
        <ul className="divide-y divide-line rounded-md border border-line bg-surface">
          {files.map((f) => (
            <li key={f.name + f.size} className="flex items-center justify-between p-3 text-sm">
              <span>
                {f.name} <span className="text-muted">· {(f.size / 1024).toFixed(1)} KB</span>
              </span>
              <button
                type="button"
                onClick={() => setFiles(files.filter((x) => x !== f))}
                className="text-muted hover:text-danger"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
