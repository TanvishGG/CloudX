import { randomUUID } from 'node:crypto'
import { type HttpBindings } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { getCookie } from 'hono/cookie'
import { HTTPException } from 'hono/http-exception'
import { ZodError } from 'zod'
import { env, fail, origin, limit, type ContextVars } from '@/server/core'
import { rows } from '@/server/db/client'
import { cookie, lookup } from '@/server/auth/session'
import { smtp } from '@/server/auth/mail'
import { pageTitles, accountPaths, htmlFile } from '@/shared/routes'
import { auth } from '@/app/api/auth/route'
import { vault } from '@/app/api/vault/route'
import { remote } from '@/app/api/remote/route'
import { agent } from '@/app/api/agent/route'
import { previews } from '@/app/api/preview/route'

export const app = new Hono<ContextVars & { Bindings: HttpBindings }>()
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
  const sandbox = /^\/preview\/[a-f0-9]{32}$/.test(c.req.path)
  c.header(
    'Content-Security-Policy',
    sandbox
      ? "default-src 'none'; script-src 'self' blob: 'wasm-unsafe-eval'; frame-src 'self' about:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'"
      : "default-src 'self'; script-src 'self'; worker-src 'self' blob:; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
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

app.get('/preview/:id{[a-f0-9]{32}}', serveStatic({ path: 'dist/account.html' }))

for (const path of [...accountPaths, ...Object.keys(pageTitles)]) {
  app.get(path, serveStatic({ path: 'dist/' + htmlFile(path) }))
  if (path !== '/') app.get(path + '/', (c) => c.redirect(path, 308))
}
// Keep generated HTML files on their canonical routes.
app.get('*', (c, next) => (c.req.path.endsWith('.html') ? c.notFound() : next()))
app.get('*', serveStatic({ root: 'dist' }))
