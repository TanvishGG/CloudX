import { useEffect, useRef, useState } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { SearchAddon } from '@xterm/addon-search'
import { Plus, Search, X } from 'lucide-react'
import '@xterm/xterm/css/xterm.css'
import type { Event, Reply } from '@/shared/contracts'
type Pty = {
  term: Terminal
  fit: FitAddon
  search: SearchAddon
  box: HTMLDivElement
  observer: ResizeObserver
}
export function Shell({ id, problems }: { id: string; problems: string[] }) {
  const [tabs, setTabs] = useState<string[]>([]),
    [current, setCurrent] = useState(''),
    [issue, setIssue] = useState(''),
    [showProblems, setShowProblems] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const handles = useRef(new Map<string, Pty>()),
    socket = useRef<WebSocket | null>(null),
    counter = useRef(0)
  function send(id: string, event: Event) {
    if (socket.current?.readyState === WebSocket.OPEN)
      socket.current.send(JSON.stringify({ v: 1, id, seq: ++counter.current, event }))
  }
  function add() {
    if (handles.current.size >= 8) return
    const key = crypto.randomUUID(),
      box = document.createElement('div')
    container.current!.appendChild(box)
    const term = new Terminal({
      cursorBlink: true,
      scrollback: 5000,
      fontSize: 13,
      fontFamily: 'monospace',
      allowProposedApi: false,
      theme: { background: '#111116', foreground: '#e5e5ee' },
    })
    const fit = new FitAddon(),
      search = new SearchAddon()
    term.loadAddon(fit)
    term.loadAddon(search)
    term.open(box)
    const observer = new ResizeObserver(() => {
      if (box.clientWidth && box.clientHeight) fit.fit()
    })
    observer.observe(box)
    handles.current.set(key, { term, fit, box, search, observer })
    const dims = () => ({ cols: Math.min(500, term.cols), rows: Math.min(250, term.rows) })
    send(key, { type: 'open', ...dims() })
    term.onResize(() => send(key, { type: 'resize', ...dims() }))
    term.onData((data) => {
      for (let i = 0; i < data.length; i += 8000)
        send(key, { type: 'input', data: data.slice(i, i + 8000) })
    })
    setTabs([...handles.current.keys()])
    setCurrent(key)
    setShowProblems(false)
  }
  function remove(key: string) {
    const p = handles.current.get(key)
    if (!p) return
    p.observer.disconnect()
    p.term.dispose()
    p.box.remove()
    handles.current.delete(key)
    send(key, { type: 'close' })
    setTabs([...handles.current.keys()])
    setCurrent((old) => (old === key ? ([...handles.current.keys()].at(-1) ?? '') : old))
  }
  useEffect(() => {
    const ws = new WebSocket(
      (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/api/terminal/' + id,
    )
    socket.current = ws
    let seq = 0
    ws.onopen = add
    ws.onmessage = (e) => {
      const msg: Reply = JSON.parse(e.data)
      if (msg.v !== 1 || msg.seq !== ++seq) return ws.close()
      const p = handles.current.get(msg.id)
      if (!p) return
      if (msg.type === 'data') {
        const data = Uint8Array.from(atob(msg.data), (b) => b.charCodeAt(0))
        p.term.write(data, () => send(msg.id, { type: 'ack', count: data.length }))
      } else {
        p.term.writeln('\r\n[' + (msg.data || 'Shell exited') + ']')
        p.term.options.disableStdin = true
      }
    }
    ws.onclose = () => setIssue('Terminal connection closed. Reconnect to start new shells.')
    return () => {
      ws.onclose = null
      ws.close()
      for (const k of handles.current.keys()) remove(k)
    }
  }, [id])
  useEffect(() => {
    for (const [k, p] of handles.current) {
      p.box.hidden = k !== current
      if (k === current && !showProblems) {
        p.fit.fit()
        p.term.focus()
      }
    }
  }, [current, showProblems])
  return (
    <section className="shell">
      <div className="tabs">
        {tabs.map((key, i) => (
          <div key={key} className={!showProblems && current === key ? 'active' : ''}>
            <button
              onClick={() => {
                setCurrent(key)
                setShowProblems(false)
              }}
            >
              Terminal {i + 1}
            </button>
            <button className="icon" aria-label="Close terminal" onClick={() => remove(key)}>
              <X />
            </button>
          </div>
        ))}
        <button
          className="icon"
          title="New terminal"
          disabled={!!issue || tabs.length === 8}
          onClick={add}
        >
          <Plus />
        </button>
        <button
          className="icon"
          title="Search terminal"
          onClick={() => {
            const text = prompt('Find in terminal')
            if (text) handles.current.get(current)?.search.findNext(text)
          }}
        >
          <Search />
        </button>
        <button className={showProblems ? 'active' : ''} onClick={() => setShowProblems(true)}>
          Problems ({problems.length})
        </button>
      </div>
      {issue && <span className="error">{issue}</span>}
      <div className="term" hidden={showProblems} ref={container} />
      {showProblems && <pre>{problems.join('\n') || 'No diagnostics for open files.'}</pre>}
    </section>
  )
}
