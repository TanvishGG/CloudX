import { api } from '@/lib/api'
import { type Attempt } from './useOperation'
import type { Dispatch, SetStateAction } from 'react'

export type Tunnel = { host: string; port: number }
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
  return (
    <>
      <p>Open an HTTP service on the remote machine’s 127.0.0.1 in an isolated preview tab.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const port = Number(new FormData(e.currentTarget).get('port'))
          const win = window.open('about:blank', '_blank')
          if (win) win.opener = null
          void attempt(async () => {
            try {
              if (!win) throw Error('Allow pop-ups to open previews.')
              const t = await api<{ host: string; url: string }>('preview/' + id, {
                port,
              })
              setTunnels((prev) => [...prev, { host: t.host, port }])
              win.location.replace(t.url)
            } catch (e) {
              win?.close()
              throw e
            }
          })
        }}
      >
        <label>
          Remote port
          <input required type="number" min={1} max={65535} name="port" />
        </label>
        <button className="primary">Open preview</button>
      </form>
      {tunnels.map((t) => (
        <div className="line" key={t.host}>
          <a href={'https://' + t.host} target="_blank" rel="noreferrer">
            Port {t.port}
          </a>
          <button
            onClick={() =>
              attempt(async () => {
                await api('preview/' + id, { stop: t.host })
                setTunnels(tunnels.filter((x) => x !== t))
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
