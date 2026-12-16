import { Hono } from 'hono'
import { z } from 'zod'
import { port } from '@/shared/contracts'
import { random, hash, fail, origin, type ContextVars } from '@/server/core'
import { getRemote } from '@/server/ssh/sessions'
import { tunnels, domain, stop } from '@/server/preview/proxy'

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
