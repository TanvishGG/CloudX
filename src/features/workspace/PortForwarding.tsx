import { api } from '@/lib/api'
import { type Attempt } from './useOperation'
import { useState, type Dispatch, type SetStateAction } from 'react'

export type Tunnel = { host: string; base: string; port: number }
export function PortForwarding({
  id,
  attempt,
  tunnels,
  setTunnels,
}: {
  id: string
  attempt: Attempt
  tunnels: Tunnel[]
  setTunnels: Dispatch<SetStateAction<Tunnel[]>>
}) {
  const [opening, setOpening] = useState(false)
  return (
    <>
      <p>
        Start your app on the SSH server. For 127.0.0.1:5173, enter 5173 to open it in a new tab.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const port = Number(new FormData(e.currentTarget).get('port'))
          if (opening) return
          const current = tunnels.find((t) => t.port === port)
          const win = window.open('about:blank', '_blank')
          if (win) {
            win.opener = null
            win.document.title = 'CloudX preview'
            win.document.body.textContent = 'Opening port ' + port + '…'
          }
          setOpening(true)
          void attempt(async () => {
            try {
              if (!win) throw Error('Allow pop-ups to open previews.')
              if (current) {
                win.location.replace(current.base)
                return
              }
              const t = await api<{ host: string; url: string; base: string }>('preview/' + id, {
                port,
              })
              setTunnels((prev) => [...prev, { host: t.host, base: t.base, port }])
              win.location.replace(t.url)
            } catch (e) {
              win?.close()
              throw e
            } finally {
              setOpening(false)
            }
          })
        }}
      >
        <label>
          Remote port
          <input required type="number" min={1} max={65535} name="port" />
        </label>
        <button className="primary" disabled={opening}>
          {opening ? 'Opening…' : 'Open preview'}
        </button>
      </form>
      {tunnels.map((t) => (
        <div className="line" key={t.host}>
          <a href={t.base} target="_blank" rel="noreferrer">
            Port {t.port}
          </a>
          <button
            onClick={() =>
              attempt(async () => {
                await api('preview/' + id, { stop: t.host })
                setTunnels((prev) => prev.filter((x) => x !== t))
              })
            }
          >
            Stop
          </button>
        </div>
      ))}
    </>
  )
}
