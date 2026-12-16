import http, { type IncomingMessage, type ServerResponse } from 'node:http'
import { type Duplex } from 'node:stream'
import { Hono } from 'hono'
import { z } from 'zod'
import { port } from '@cloudx/protocol'
import { env, random, hash, fail, limit, origin, type ContextVars } from './base'
import { active, touch, getRemote, type Remote } from './remote'
import { readCookie } from './terminal'
import { call } from './files'

const domain = env.PREVIEW_DOMAIN?.toLowerCase()
const name = '__Host-cloudx-preview'
type Tunnel = {
  remote: Remote
  port: number
  ticket?: string
  until: number
  secret?: string
  dispose: () => void
  channels: Set<Duplex>
}
const tunnels = new Map<string, Tunnel>()
function stop(host: string) {
  const t = tunnels.get(host)
  tunnels.delete(host)
  t?.remote.closed.signal.removeEventListener('abort', t.dispose)
  for (const ch of t?.channels ?? []) ch.destroy()
}
export const previews = new Hono<ContextVars>()
previews.post('/:id', async (c) => {
  const r = getRemote(c.req.param('id'), c.get('identity'))
  const body = z
    .union([z.object({ port }), z.object({ stop: z.string() })])
    .parse(await c.req.json())
  if ('stop' in body) {
    if (tunnels.get(body.stop)?.remote !== r) return fail('Unknown preview.', 404)
    stop(body.stop)
    return c.json({ ok: true })
  }
  if (!domain || !/^[a-z0-9.-]+$/.test(domain) || new URL(origin).hostname.endsWith(domain))
    return fail('Configure a separate HTTPS preview domain first.', 503)
  if ([...tunnels.values()].filter((t) => t.remote === r).length >= 5)
    return fail('Preview limit reached.', 429)
  const host = hash(random()).slice(0, 32) + '.' + domain
  const ticket = random()
  const dispose = () => stop(host)
  tunnels.set(host, {
    remote: r,
    port: body.port,
    ticket: hash(ticket),
    until: Date.now() + 60000,
    channels: new Set(),
    dispose,
  })
  r.closed.signal.addEventListener('abort', dispose, { once: true })
  return c.json({ host, url: 'https://' + host + '/_cloudx/' + ticket })
})
setInterval(() => {
  for (const [host, t] of tunnels) if (t.ticket && t.until < Date.now()) stop(host)
}, 10000).unref()
export function previewHost(host?: string) {
  return !!domain && host?.endsWith('.' + domain)
}
export async function forward(r: Remote, port: number) {
  if (!active(r)) return fail('Disconnected', 403)
  return call<Duplex>((cb) => r.client.forwardOut('127.0.0.1', 0, '127.0.0.1', port, cb))
}
export async function proxy(
  req: IncomingMessage,
  res?: ServerResponse,
  socket?: Duplex,
  head?: Buffer,
) {
  const host = req.headers.host || '',
    t = tunnels.get(host),
    url = req.url || '/'
  const deny = () => {
    res?.writeHead(403).end()
    socket?.destroy()
  }
  if (!t || !active(t.remote) || !url.startsWith('/') || url.startsWith('//')) return deny()
  if (
    res &&
    t.ticket &&
    req.method === 'GET' &&
    url.startsWith('/_cloudx/') &&
    t.until > Date.now() &&
    hash(url.slice(9)) === t.ticket
  ) {
    const secret = random()
    t.secret = hash(secret)
    delete t.ticket
    res
      .writeHead(303, {
        location: '/',
        'set-cookie': name + '=' + secret + '; Secure; HttpOnly; SameSite=Strict; Path=/',
        'referrer-policy': 'no-referrer',
        'cache-control': 'no-store',
      })
      .end()
    return
  }
  const secret = readCookie(req.headers.cookie, name)
  if (
    !secret ||
    hash(secret) !== t.secret ||
    t.channels.size >= 32 ||
    (socket && req.headers.origin !== 'https://' + host)
  )
    return deny()
  limit('preview:' + host, 1200)
  touch(t.remote)
  const ch = await forward(t.remote, t.port)
  if (tunnels.get(host) !== t || t.channels.size >= 32) {
    ch.destroy()
    return deny()
  }
  t.channels.add(ch)
  ch.once('close', () => t.channels.delete(ch))
  ch.on('error', () => {
    socket?.destroy()
    res?.destroy()
  })
  const headers: http.OutgoingHttpHeaders = { ...req.headers, host: '127.0.0.1:' + t.port }
  for (const h of Object.keys(headers))
    if (/^(proxy-|x-forwarded|forwarded|x-real-ip)/i.test(h)) delete headers[h]
  if (req.headers.cookie)
    headers.cookie = req.headers.cookie
      .split(';')
      .filter((s) => !s.trim().startsWith(name + '='))
      .join(';')
  const upstream = http.request(
    { method: req.method, path: url, headers, createConnection: () => ch },
    (reply) => {
      if (!res) {
        reply.destroy()
        return deny()
      }
      const out = reply.headers
      if (out['set-cookie'])
        out['set-cookie'] = out['set-cookie'].filter(
          (s) => !s.trim().startsWith(name + '=') && !/;\s*domain\s*=/i.test(s),
        )
      if (out.location)
        out.location = out.location.replace(
          new RegExp('^http://(?:localhost|127\\.0\\.0\\.1):' + t.port + '(?=/|$)'),
          'https://' + host,
        )
      out['cache-control'] = 'no-store'
      res.writeHead(reply.statusCode ?? 502, out)
      reply.pipe(res)
    },
  )
  upstream.on('error', () => {
    if (res && !res.headersSent) res.writeHead(502).end()
    else res?.destroy()
    socket?.destroy()
  })
  if (socket) {
    upstream.once('upgrade', (reply, stream, rest) => {
      const safe = Object.entries(reply.headers).filter(([k]) =>
        [
          'connection',
          'upgrade',
          'sec-websocket-accept',
          'sec-websocket-protocol',
          'sec-websocket-extensions',
        ].includes(k),
      )
      socket.write(
        'HTTP/1.1 101 Switching Protocols\r\n' +
          safe.map(([k, v]) => k + ': ' + v).join('\r\n') +
          '\r\n\r\n',
      )
      if (rest.length) socket.write(rest)
      if (head?.length) stream.write(head)
      socket.pipe(stream).pipe(socket)
    })
    socket.on('close', () => ch.destroy())
    upstream.end()
  } else {
    res?.on('close', () => ch.destroy())
    req.pipe(upstream)
  }
}
