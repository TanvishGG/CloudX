import { WebSocketServer, WebSocket } from 'ws'
import type { IncomingMessage } from 'node:http'
import type { Duplex } from 'node:stream'
import type { ClientChannel } from 'ssh2'
import { frame, type Reply } from '@cloudx/protocol'
import { cookie, lookup } from './auth'
import { origin, limit } from './base'
import { active, getRemote, quote, touch, type Remote } from './remote'
const server = new WebSocketServer({ noServer: true, maxPayload: 65536, perMessageDeflate: false })
export function readCookie(header: string | undefined, key: string) {
  return header
    ?.split(';')
    .map((p) => p.trim())
    .find((p) => p.startsWith(key + '='))
    ?.slice(key.length + 1)
}
export async function upgrade(req: IncomingMessage, socket: Duplex, head: Buffer) {
  const match = req.url?.match(/^\/api\/terminal\/([a-f\d-]{36})$/)
  if (req.headers.origin !== origin || !match) return socket.destroy()
  const identity = await lookup(readCookie(req.headers.cookie, cookie))
  if (!identity) return socket.destroy()
  limit('socket:' + identity.sid, 20)
  const r = getRemote(match[1], identity)
  server.handleUpgrade(req, socket, head, (ws) => terminals(ws, r))
}
export function terminals(ws: WebSocket, r: Remote) {
  const channels = new Map<string, { ch?: ClientChannel; pending: number }>()
  let seq = 0,
    incoming = 0,
    alive = true
  const close = () => ws.terminate()
  r.closed.signal.addEventListener('abort', close)
  const heartbeat = setInterval(() => {
    if (!alive || !active(r)) return close()
    alive = false
    ws.ping()
  }, 15000)
  ws.on('pong', () => {
    alive = true
  })
  function send(id: string, type: Reply['type'], data = '') {
    if (ws.readyState !== WebSocket.OPEN) return
    if (ws.bufferedAmount > 2 ** 20) return close()
    ws.send(JSON.stringify({ v: 1, id, seq: ++seq, type, data } satisfies Reply))
  }
  function remove(id: string) {
    const state = channels.get(id)
    if (!state) return
    channels.delete(id)
    r.terminals--
    state.ch?.close()
    send(id, 'exit')
  }
  ws.on('close', () => {
    clearInterval(heartbeat)
    r.closed.signal.removeEventListener('abort', close)
    for (const id of channels.keys()) remove(id)
  })
  ws.on('error', close)
  ws.on('message', (raw) => {
    try {
      limit('frames:' + r.sid, 400, 1000)
      const { id, event, seq } = frame.parse(JSON.parse(raw.toString()))
      if (seq !== ++incoming || !active(r)) return close()
      touch(r)
      if (event.type === 'open') {
        if (channels.has(id) || r.terminals >= 8) return send(id, 'error', 'Terminal limit reached')
        const state: { ch?: ClientChannel; pending: number } = { pending: 0 }
        channels.set(id, state)
        r.terminals++
        r.client.shell(
          { term: 'xterm-256color', cols: event.cols, rows: event.rows },
          (err, ch) => {
            if (err) {
              remove(id)
              return
            }
            if (channels.get(id) !== state) {
              ch.close()
              return
            }
            state.ch = ch
            ch.on('close', () => remove(id))
            ch.on('error', () => remove(id))
            ch.on('data', (b: Buffer) => {
              state.pending += b.length
              send(id, 'data', b.toString('base64'))
              if (state.pending > 131072) ch.pause()
            })
            ch.write('cd ' + quote(r.info.root) + '\r')
          },
        )
        return
      }
      const state = channels.get(id)
      if (!state) return
      if (event.type === 'close') return remove(id)
      const ch = state.ch
      if (!ch) return
      if (event.type === 'resize') ch.setWindow(event.rows, event.cols, 0, 0)
      if (event.type === 'input') {
        if (ch.writableLength > 262144) return remove(id)
        ch.write(event.data)
      }
      if (event.type === 'ack') {
        state.pending -= event.count
        if (state.pending < 0) return close()
        if (state.pending < 65536) ch.resume()
      }
    } catch {
      close()
    }
  })
}
