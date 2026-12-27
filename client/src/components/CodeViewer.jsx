import { useEffect, useRef, useState } from 'react'
import Editor from '@monaco-editor/react'
import { defineMidnight, monacoTheme } from '../lib/monaco'
import { useTheme } from '../lib/theme'
import { buildDecorations } from '../lib/findings'

// Read-only code with a coloured bar on every line that has a finding.
// Selecting a finding highlights its line and scrolls to it.
export default function CodeViewer({ code, language, findings, selected }) {
  const editorRef = useRef(null)
  const decorationsRef = useRef(null)
  const [ready, setReady] = useState(false)
  const [theme] = useTheme()

  useEffect(() => {
    const editor = editorRef.current
    if (!ready || !editor) return
    const decorations = buildDecorations(findings, selected?.id, editor.getModel().getLineCount())
    if (decorationsRef.current) decorationsRef.current.set(decorations)
    else decorationsRef.current = editor.createDecorationsCollection(decorations)
  }, [ready, findings, selected])

  useEffect(() => {
    const editor = editorRef.current
    if (!ready || !editor || !selected?.line_number) return
    editor.revealLineInCenter(Math.min(selected.line_number, editor.getModel().getLineCount()))
  }, [ready, selected])

  return (
    <div className="overflow-hidden rounded-md border border-line">
      <Editor
        height="70vh"
        language={language}
        theme={monacoTheme(theme)}
        value={code}
        beforeMount={defineMidnight}
        onMount={(editor) => {
          editorRef.current = editor
          setReady(true)
        }}
        options={{
          readOnly: true,
          minimap: { enabled: false },
          fontSize: 14,
          scrollBeyondLastLine: false,
          automaticLayout: true,
          renderLineHighlight: 'none',
          domReadOnly: true,
        }}
      />
    </div>
  )
}
