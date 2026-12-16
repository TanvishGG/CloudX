import { useEffect, useRef, useState } from 'react'
import type { Workspace, Document, Change } from '@/shared/contracts'
import { api, message } from '@/lib/api'
import { createModel, diagnostics, type Model } from '@/features/editor/Editor'
import { type Attempt } from '@/features/workspace/useOperation'

type Tab = Document & { model: Model; changed?: boolean }
export function useEditorTabs({
  workspace,
  autosave,
  refresh,
  setError,
  attempt,
}: {
  workspace?: Workspace
  autosave: boolean
  refresh: () => void
  setError: (message: string) => void
  attempt: Attempt
}) {
  const [change, review] = useState<Change>()
  const [problems, setProblems] = useState<string[]>([])
  const [files, setFiles] = useState<Tab[]>([]),
    [path, setPath] = useState(''),
    [other, setOther] = useState('')
  const [revision, update] = useState(0)
  const current = files.find((f) => f.path === path),
    second = files.find((f) => f.path === other)
  const fileUrl = 'remote/' + workspace?.id + '/files'
  const models = useRef(new Set<Model>()),
    saving = useRef(new Set<Model>())
  const dirty = (tab: Tab) => tab.model.getValue() !== tab.text
  const dirtyPath = (p: string) => files.some((f) => f.path === p && dirty(f))
  useEffect(() => {
    if (!workspace) return
    const sub = diagnostics(workspace.id, setProblems)
    const all = models.current
    return () => {
      sub.dispose()
      for (const model of all) model.dispose()
    }
  }, [workspace])
  useEffect(() => {
    const guard = (e: BeforeUnloadEvent) => {
      if (files.some(dirty)) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [files])
  useEffect(() => {
    if (!current || current.changed) return
    const timer = setInterval(async () => {
      if (saving.current.has(current.model) || document.hidden) return
      try {
        const doc = await api<Document>(fileUrl, { action: 'read', path: current.path })
        if (doc.version !== current.version)
          setFiles((all) => all.map((f) => (f === current ? { ...f, changed: true } : f)))
      } catch (e) {
        setError(message(e))
      }
    }, 15000)
    return () => clearInterval(timer)
  }, [current, fileUrl])
  useEffect(() => {
    if (!autosave) return
    const t = setTimeout(() => {
      for (const tab of files) if (dirty(tab) && !tab.changed) void save(tab)
    }, 1400)
    return () => clearTimeout(t)
  }, [autosave, revision, files])
  async function save(tab: Tab) {
    if (!dirty(tab) || saving.current.has(tab.model)) return
    await attempt(async () => {
      saving.current.add(tab.model)
      try {
        const doc = await api<Document>(fileUrl, {
          action: 'save',
          path: tab.path,
          text: tab.model.getValue(),
          version: tab.version,
        })
        setFiles((prev) =>
          prev.map((f) => (f.model === tab.model ? { ...f, ...doc, changed: false } : f)),
        )
      } finally {
        saving.current.delete(tab.model)
      }
    })
  }
  function close(tab: Tab) {
    if (dirty(tab) && !confirm('Discard unsaved changes to ' + tab.path + '?')) return
    setFiles((prev) => prev.filter((f) => f !== tab))
    if (tab === current) setPath(files.find((f) => f !== tab)?.path ?? '')
    if (tab === second) setOther('')
    models.current.delete(tab.model)
    tab.model.dispose()
  }
  async function open(p: string, reload = false) {
    if (!workspace) return
    const existing = files.find((f) => f.path === p)
    if (!reload) {
      setPath(p)
      review(undefined)
    }
    if (existing && !reload) return
    const doc = await api<Document>(fileUrl, { action: 'read', path: p })
    const model = createModel(workspace.id, p, doc.text)
    if (existing) {
      if (dirty(existing) && !confirm('Replace your unsaved changes with the remote file?')) return
      model.setValue(doc.text)
    } else if (!models.current.has(model)) {
      model.onDidChangeContent(() => update((v) => v + 1))
      models.current.add(model)
    }
    setFiles((prev) => [...prev.filter((f) => f.path !== p), { ...doc, model }])
  }
  async function reload(p: string, deleted: boolean) {
    refresh()
    const tab = files.find((f) => f.path === p)
    if (deleted) {
      if (tab) close(tab)
      return
    }
    if (tab) await open(p, true)
  }
  return {
    files,
    path,
    setPath,
    other,
    setOther,
    current,
    second,
    fileUrl,
    dirty,
    dirtyPath,
    problems,
    save,
    close,
    open,
    reload,
    change,
    review,
  }
}
