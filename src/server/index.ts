import { createServer } from 'node:http'
import { getRequestListener } from '@hono/node-server'
import { env, origin } from '@/server/core'
import { pool, rows } from '@/server/db/client'
import { shutdown } from '@/server/ssh/sessions'
import { upgrade } from '@/server/ssh/terminal'
import { previewHost } from '@/server/preview/address'
import { proxy, upgradePreview } from '@/server/preview/proxy'
import { app } from './http'

const listen = getRequestListener(app.fetch)
const host = new URL(origin).host
const server = createServer((req, res) => {
  if (previewHost(req.headers.host)) {
    void proxy(req, res).catch(() => (res.headersSent ? res.destroy() : res.writeHead(502).end()))
    return
  }
  if (req.headers.host !== host && req.url !== '/health') {
    res.writeHead(400).end()
    return
  }
  void listen(req, res)
})
server.on('upgrade', (req, socket, head) => {
  socket.on('error', () => socket.destroy())
  if (previewHost(req.headers.host))
    void proxy(req, undefined, socket, head).catch(() => socket.destroy())
  else if (req.headers.host === host) {
    const handle = req.url?.startsWith('/api/preview/socket/') ? upgradePreview : upgrade
    void handle(req, socket, head).catch(() => socket.destroy())
  } else socket.destroy()
})
setInterval(
  () =>
    void rows(
      'delete from cloudx.sessions where expires<now();delete from cloudx.challenges where expires<now()',
    ).catch(() => {}),
  3600000,
).unref()
server.listen(Number(env.PORT || 3000), env.BIND || '127.0.0.1', () =>
  console.log('CloudX listening at ' + origin),
)
for (const signal of ['SIGTERM', 'SIGINT'])
  process.once(signal, () => {
    shutdown()
    server.close(() => void pool?.end())
    setTimeout(() => process.exit(0), 10000).unref()
  })
