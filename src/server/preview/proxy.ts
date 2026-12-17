import http, { type IncomingMessage, type ServerResponse } from 'node:http'
import { type Duplex } from 'node:stream'
import { origin, random, hash, fail, limit } from '@/server/core'
import { active, getRemote, touch, type Remote } from '@/server/ssh/sessions'
import { cookie, lookup, readCookie } from '@/server/auth/session'
import { call } from '@/server/ssh/files'

export const name = '__Host-cloudx-preview'
export type Tunnel = {
  base: string
  remote: Remote
  port: number
  ticket?: string
  until: number
  secret?: string
  dispose: () => void
  channels: Set<Duplex>
}
export const tunnels = new Map<string, Tunnel>()
export function stop(host: string) {
  const t = tunnels.get(host)
  tunnels.delete(host)
  t?.remote.closed.signal.removeEventListener('abort', t.dispose)
  for (const ch of t?.channels ?? []) ch.destroy()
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
        'set-cookie': name + '=' + secret + '; Secure; HttpOnly; SameSite=Lax; Path=/',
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
    (socket && req.headers.origin !== t.base)
  )
    return deny()
  return relay(req, host, t, url, res, socket, head)
}

export async function upgradePreview(req: IncomingMessage, socket: Duplex, head: Buffer) {
  const url = new URL(req.url!, origin)
  const host = url.pathname.slice('/api/preview/socket/'.length)
  const path = url.searchParams.get('path')
  const t = tunnels.get(host)
  if (
    !/^[a-f0-9]{32}$/.test(host) ||
    !t ||
    req.headers.origin !== origin ||
    req.headers.upgrade?.toLowerCase() !== 'websocket' ||
    !path ||
    !path.startsWith('/') ||
    path.startsWith('//') ||
    /[^\x21-\x7e]|\\/.test(path)
  )
    return socket.destroy()
  const identity = await lookup(readCookie(req.headers.cookie, cookie))
  if (
    !identity ||
    identity.sid !== t.remote.sid ||
    getRemote(t.remote.info.id, identity) !== t.remote ||
    t.channels.size >= 32
  )
    return socket.destroy()
  return relay(req, host, t, path, undefined, socket, head)
}

async function relay(
  req: IncomingMessage,
  host: string,
  t: Tunnel,
  url: string,
  res?: ServerResponse,
  socket?: Duplex,
  head?: Buffer,
) {
  limit('preview:' + host, 1200)
  touch(t.remote)
  const ch = await forward(t.remote, t.port).catch(() => undefined)
  if (!ch) {
    res
      ?.writeHead(502, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' })
      .end(
        'CloudX could not connect to 127.0.0.1:' +
          t.port +
          ' on the SSH server. Start the HTTP service and check that the SSH server allows port forwarding.',
      )
    socket?.destroy()
    return
  }
  if (tunnels.get(host) !== t || t.channels.size >= 32) {
    ch.destroy()
    res?.writeHead(403).end()
    socket?.destroy()
    return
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
  if (headers.origin === t.base || (socket && headers.origin === origin))
    headers.origin = 'http://127.0.0.1:' + t.port
  if (socket && t.base.startsWith(origin + '/preview/')) {
    for (const key of Object.keys(headers))
      if (
        !['host', 'origin', 'upgrade', 'connection'].includes(key) &&
        !key.startsWith('sec-websocket-')
      )
        delete headers[key]
  } else if (req.headers.cookie)
    headers.cookie = req.headers.cookie
      .split(';')
      .filter((s) => !s.trim().startsWith(name + '='))
      .join(';')
  const upstream = http.request(
    { method: req.method, path: url, headers, createConnection: () => ch },
    (reply) => {
      if (!res) {
        reply.destroy()
        socket?.destroy()
        return
      }
      const out = reply.headers
      if (out['set-cookie'])
        out['set-cookie'] = out['set-cookie'].filter(
          (s) => !s.trim().startsWith(name + '=') && !/;\s*domain\s*=/i.test(s),
        )
      if (out.location)
        out.location = out.location.replace(
          new RegExp('^http://(?:localhost|127\\.0\\.0\\.1):' + t.port + '(?=/|$)'),
          t.base,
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
