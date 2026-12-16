import { useEffect, useState } from 'react'
import {
  File,
  Folder,
  FolderOpen,
  Link2,
  Ellipsis,
  Eye,
  EyeOff,
  FilePlus2,
  FolderPlus,
  RefreshCw,
} from 'lucide-react'
import type { Document, Entry } from '@/shared/contracts'
import { api, message } from '@/lib/api'
type Props = {
  url: string
  open: (path: string) => void
  refresh: () => void
  report: (s: string) => void
  protect: (path: string) => boolean
}
function Directory(props: Props & { path: string; hidden: boolean; depth: number }) {
  const { url, open, refresh, report, protect, path, hidden, depth } = props
  const [entries, setEntries] = useState<Entry[]>([]),
    [more, setMore] = useState(false)
  const [expanded, setExpanded] = useState<string[]>([]),
    [menu, setMenu] = useState('')
  async function load(offset: number) {
    try {
      const data = await api<{ entries: Entry[]; more: boolean }>(url, {
        action: 'list',
        path,
        offset,
      })
      setEntries((prev) => (offset ? [...prev, ...data.entries] : data.entries))
      setMore(data.more)
    } catch (e) {
      report(message(e))
    }
  }
  useEffect(() => {
    void load(0)
  }, [path, url])
  async function manage(action: string, p: string, dir: boolean) {
    setMenu('')
    try {
      if (action !== 'copy' && protect(p))
        throw Error('Close affected tabs before changing this path.')
      if (action === 'delete') {
        if (!confirm('Permanently delete ' + p + '?')) return
        const doc = dir ? undefined : await api<Document>(url, { action: 'read', path: p })
        await api(url, { action, path: p, version: doc?.version })
      } else {
        const to = prompt('New path relative to workspace', p)
        if (!to || to === p) return
        await api(url, { action, path: p, to })
      }
      refresh()
    } catch (e) {
      report(message(e))
    }
  }
  return (
    <>
      {entries
        .filter((e) => hidden || !e.name.startsWith('.'))
        .sort(
          (a, b) =>
            Number(b.kind === 'dir') - Number(a.kind === 'dir') || a.name.localeCompare(b.name),
        )
        .map((e) => {
          const p = path ? path + '/' + e.name : e.name,
            dir = e.kind === 'dir',
            expandedHere = expanded.includes(p)
          const Icon = dir ? (expandedHere ? FolderOpen : Folder) : e.kind === 'link' ? Link2 : File
          return (
            <div key={p}>
              <div
                className="tree"
                style={{ paddingLeft: 6 + depth * 13 }}
                title={p + ' · ' + e.mode.toString(8) + ' · ' + e.size + ' bytes'}
                onContextMenu={(ev) => {
                  ev.preventDefault()
                  setMenu(p)
                }}
              >
                <button
                  disabled={e.kind !== 'file' && !dir}
                  onClick={() =>
                    dir
                      ? setExpanded(
                          expandedHere ? expanded.filter((x) => x !== p) : [...expanded, p],
                        )
                      : open(p)
                  }
                >
                  <Icon />
                  <span>{e.name}</span>
                </button>
                <button
                  className="icon"
                  aria-label={'Actions for ' + e.name}
                  onClick={() => setMenu(menu === p ? '' : p)}
                >
                  <Ellipsis />
                </button>
              </div>
              {menu === p && (
                <div className="actions">
                  <button onClick={() => manage('move', p, dir)}>Move / rename</button>
                  {!dir && <button onClick={() => manage('copy', p, false)}>Copy</button>}
                  <button className="danger" onClick={() => manage('delete', p, dir)}>
                    Delete
                  </button>
                </div>
              )}
              {dir && expandedHere && <Directory {...props} path={p} depth={depth + 1} />}
            </div>
          )
        })}
      {more && <button onClick={() => load(entries.length)}>Load more</button>}
    </>
  )
}
export function Explorer(props: Props) {
  const [hidden, setHidden] = useState(false)
  async function create(dir: boolean) {
    const path = prompt((dir ? 'Folder' : 'File') + ' path relative to workspace')
    if (!path) return
    try {
      await api(props.url, { action: dir ? 'mkdir' : 'save', path, text: '', version: null })
      props.refresh()
      if (!dir) props.open(path)
    } catch (e) {
      props.report(message(e))
    }
  }
  return (
    <>
      <div className="toolbar">
        <button title="Create file" onClick={() => create(false)}>
          <FilePlus2 />
        </button>
        <button title="Create folder" onClick={() => create(true)}>
          <FolderPlus />
        </button>
        <button title="Show or hide dotfiles" onClick={() => setHidden(!hidden)}>
          {hidden ? <EyeOff /> : <Eye />}
        </button>
        <button title="Refresh" onClick={props.refresh}>
          <RefreshCw />
        </button>
      </div>
      <Directory {...props} depth={0} path="" hidden={hidden} />
    </>
  )
}
