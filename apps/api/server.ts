import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { getRequestListener, type HttpBindings } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { getCookie } from 'hono/cookie'
import { HTTPException } from 'hono/http-exception'
import { ZodError } from 'zod'
import { env, fail, origin, limit, type ContextVars } from './base'
import { pool, rows } from './db'
import { auth, cookie, lookup } from './auth'
import { smtp } from './mail'
import { vault } from './vault'
import { remote, shutdown } from './remote'
import { agent } from './agent'
import { upgrade } from './terminal'
import { previews, previewHost, proxy } from './preview'

const app = new Hono<ContextVars & { Bindings: HttpBindings }>()
app.onError((e, c) => {
  if (e instanceof HTTPException) return c.json({ error: e.message }, e.status)
  if (e instanceof ZodError || e instanceof SyntaxError)
    return c.json({ error: 'Check the submitted fields.' }, 400)
  return c.json(
    { error: 'Operation unavailable. Check service configuration and connection.' },
    503,
  )
})
app.use('*', async (c, next) => {
  const request = randomUUID()
  const start = Date.now()
  c.header('X-Request-ID', request)
  c.header('Referrer-Policy', 'no-referrer')
  c.header('X-Content-Type-Options', 'nosniff')
  c.header(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; worker-src 'self' blob:; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
  )
  if (c.req.path.startsWith('/api/')) {
    c.header('Cache-Control', 'no-store')
    const ip =
      env.TRUST_PROXY === '1' ? c.req.header('x-real-ip') : c.env.incoming.socket.remoteAddress
    limit('api:' + ip, 600)
    if (c.req.path.startsWith('/api/auth/') && c.req.method === 'POST') limit('auth:' + ip, 30)
    if (
      c.req.method !== 'GET' &&
      (c.req.header('origin') !== origin ||
        c.req.header('content-type')?.split(';')[0] !== 'application/json')
    )
      return fail('Origin rejected.', 403)
  }
  await next()
  if (c.req.path.startsWith('/api/'))
    console.info(JSON.stringify({ request, status: c.res.status, ms: Date.now() - start }))
})
app.get('/health', (c) => c.json({ ok: true }))
app.get('/ready', async (c) => {
  try {
    await rows('select id from cloudx.users limit 0')
    if (
      (env.AUTH_SECRET?.length ?? 0) >= 32 &&
      (smtp || (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET))
    )
      return c.json({ ready: true })
  } catch {}
  return c.json({ ready: false }, 503)
})
app.use(
  '/api/*',
  bodyLimit({ maxSize: 2200000, onError: (c) => c.json({ error: 'Request too large.' }, 413) }),
)
app.route('/api/auth', auth)
app.use('/api/*', async (c, next) => {
  const who = await lookup(getCookie(c, cookie))
  if (!who) return fail('Sign in again.', 401)
  c.set('identity', who)
  await next()
})
app.route('/api/vault', vault)
app.route('/api/remote', remote)
app.route('/api/preview', previews)
app.route('/api/agent', agent)
for (const route of [
  'login',
  'signup',
  'app',
  'workspace',
  'providers',
  'docs',
  'security',
  'privacy',
  'terms',
  'cookies',
  'acceptable-use',
]) {
  const account = ['login', 'signup', 'app'].includes(route)
  app.get(
    '/' + route,
    serveStatic({ path: 'apps/web/dist/' + (account ? 'account' : route) + '.html' }),
  )
  app.get('/' + route + '/', (c) => c.redirect('/' + route, 308))
}
// Keep generated HTML files on their canonical routes.
app.get('*', (c, next) => (c.req.path.endsWith('.html') ? c.notFound() : next()))
app.get('*', serveStatic({ root: 'apps/web/dist' }))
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
  else if (req.headers.host === host) void upgrade(req, socket, head).catch(() => socket.destroy())
  else socket.destroy()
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
