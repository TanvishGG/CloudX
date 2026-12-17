import { Hono } from 'hono'
import { z } from 'zod'
import { port } from '@/shared/contracts'
import { random, hash, fail, type ContextVars } from '@/server/core'
import { getRemote } from '@/server/ssh/sessions'
import { tunnels, stop } from '@/server/preview/proxy'
import { previewAddress } from '@/server/preview/address'
import { resource } from '@/server/preview/resource'

export const previews = new Hono<ContextVars>()
previews.post('/:id', async (c) => {
  const r = getRemote(c.req.param('id'), c.get('identity'))
  const body = z
    .union([z.object({ port }), z.object({ stop: z.string() })])
    .parse(await c.req.json())
  if ('stop' in body) {
    const tunnel = tunnels.get(body.stop)
    if (tunnel && tunnel.remote !== r) return fail('Unknown preview.', 404)
    if (tunnel) stop(body.stop)
    return c.json({ ok: true })
  }
  if ([...tunnels.values()].filter((t) => t.remote === r).length >= 5)
    return fail('Preview limit reached. Stop a forwarded port first.', 429)
  const { host, base, sandbox } = previewAddress(hash(random()).slice(0, 32))
  const ticket = sandbox ? undefined : random()
  const dispose = () => stop(host)
  tunnels.set(host, {
    remote: r,
    base,
    port: body.port,
    ticket: ticket && hash(ticket),
    until: Date.now() + 60000,
    channels: new Set(),
    dispose,
  })
  r.closed.signal.addEventListener('abort', dispose, { once: true })
  return c.json({ host, base, url: ticket ? base + '/_cloudx/' + ticket : base })
})

previews.post('/resource/:host', async (c) => {
  const host = c.req.param('host')
  const tunnel = tunnels.get(host)
  const identity = c.get('identity')
  if (
    !/^[a-f0-9]{32}$/.test(host) ||
    !tunnel ||
    tunnel.remote.sid !== identity.sid ||
    getRemote(tunnel.remote.info.id, identity) !== tunnel.remote
  )
    return fail('Preview closed. Reopen the port from your workspace.', 404)
  const { path } = z.object({ path: z.string().min(1).max(8192) }).parse(await c.req.json())
  return c.json(await resource(host, tunnel, path, c.req.raw.signal))
})

setInterval(() => {
  for (const [host, t] of tunnels) if (t.ticket && t.until < Date.now()) stop(host)
}, 10000).unref()
