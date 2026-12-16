import { useEffect, useRef } from 'react'
import * as monaco from 'monaco-editor'
import Worker from 'monaco-editor/editor/editor.worker.js?worker'
import TS from 'monaco-editor/language/typescript/ts.worker.js?worker'
import JSONWorker from 'monaco-editor/language/json/json.worker.js?worker'
import HTML from 'monaco-editor/language/html/html.worker.js?worker'
import CSS from 'monaco-editor/language/css/css.worker.js?worker'
import type { Change } from '@/shared/contracts'

self.MonacoEnvironment = {
  getWorker(_, label) {
    switch (label) {
      case 'typescript':
      case 'javascript':
        return new TS()
      case 'json':
        return new JSONWorker()
      case 'html':
        return new HTML()
      case 'css':
      case 'scss':
      case 'less':
        return new CSS()
      default:
        return new Worker()
    }
  },
}
export function createModel(id: string, path: string, text: string) {
  const uri = monaco.Uri.from({ scheme: 'file', path: '/' + id + '/' + path })
  return monaco.editor.getModel(uri) ?? monaco.editor.createModel(text, undefined, uri)
}
export type Model = ReturnType<typeof createModel>
export function Editor({
  model,
  light,
  minimap,
  font,
  onSave,
}: {
  model: Model
  light: boolean
  minimap: boolean
  font: number
  onSave: () => void
}) {
  const ref = useRef<HTMLDivElement>(null),
    editor = useRef<monaco.editor.IStandaloneCodeEditor | null>(null)
  const save = useRef(onSave)
  save.current = onSave
  useEffect(() => {
    const ed = monaco.editor.create(ref.current!, {
      model,
      automaticLayout: true,
      scrollBeyondLastLine: false,
      padding: { top: 12 },
      fontFamily: 'ui-monospace, monospace',
    })
    editor.current = ed
    ed.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => save.current())
    return () => ed.dispose()
  }, [])
  useEffect(() => {
    editor.current?.setModel(model)
    editor.current?.focus()
  }, [model])
  useEffect(() => {
    editor.current?.updateOptions({ fontSize: font, minimap: { enabled: minimap } })
    monaco.editor.setTheme(light ? 'vs' : 'vs-dark')
  }, [light, minimap, font])
  return <div className="editor" ref={ref} />
}
export function Diff({ change, unified }: { change: Change; unified: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const editor = monaco.editor.createDiffEditor(ref.current!, {
      automaticLayout: true,
      readOnly: true,
      renderSideBySide: !unified,
    })
    const original = monaco.editor.createModel(change.before)
    const modified = monaco.editor.createModel(change.after)
    editor.setModel({ original, modified })
    return () => {
      editor.dispose()
      original.dispose()
      modified.dispose()
    }
  }, [change, unified])
  return <div className="editor" ref={ref} />
}
export function diagnostics(id: string, update: (items: string[]) => void) {
  const report = () =>
    update(
      monaco.editor
        .getModelMarkers({})
        .filter((m) => m.resource.path.startsWith('/' + id + '/'))
        .map(
          (m) => m.resource.path.slice(id.length + 2) + ':' + m.startLineNumber + ' ' + m.message,
        ),
    )
  report()
  return monaco.editor.onDidChangeMarkers(report)
}
