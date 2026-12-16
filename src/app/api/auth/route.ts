import { Hono } from 'hono'
import { getCookie, setCookie, deleteCookie } from 'hono/cookie'
import { randomInt } from 'node:crypto'
import { OAuth2Client, CodeChallengeMethod } from 'google-auth-library'
import { smtp, mail } from '@/server/auth/mail'
import { z } from 'zod'
import { rows } from '@/server/db/client'
import {
  env,
  origin,
  random,
  mac,
  hash,
  fail,
  limit,
  release,
  type ContextVars,
} from '@/server/core'
import { cookie, opts, login, lookup } from '@/server/auth/session'

const google = !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)
const emailSchema = z.string().trim().toLowerCase().email().max(254)
export const auth = new Hono<ContextVars>()
auth.get('/me', async (c) =>
  c.json({ user: (await lookup(getCookie(c, cookie)))?.user ?? null, google, smtp: !!smtp }),
)
auth.post('/request', async (c) => {
  if (!smtp || !mail) return fail('Email delivery is not configured.', 503)
  const { email } = z.object({ email: emailSchema }).parse(await c.req.json())
  limit('otp:' + hash(email), 5, 3600000)
  const code = String(randomInt(1000000)).padStart(6, '0')
  const digest = mac('otp', email, code)
  const sent = await rows(
    `insert into cloudx.challenges(email,digest,expires) values($1,$2,now()+interval '10 minutes')
 on conflict(email) do update set digest=excluded.digest,attempts=0,issued=now(),expires=excluded.expires
 where cloudx.challenges.issued < now()-interval '60 seconds' returning issued`,
    [email, digest],
  )
  if (!sent.length) return fail('Wait a minute before requesting another code.', 429)
  try {
    await smtp.sendMail({
      from: mail.from,
      to: email,
      subject: 'Your CloudX sign-in code',
      text:
        'Your CloudX code is ' +
        code +
        '. It expires in 10 minutes. Never share this code. If you did not request it, ignore this email.',
    })
  } catch {
    await rows('delete from cloudx.challenges where email=$1 and digest=$2', [email, digest])
    return fail('Email delivery failed. Try again later.', 503)
  }
  return c.json({ sent: true })
})
auth.post('/verify', async (c) => {
  if (!smtp) return fail('Email unavailable', 503)
  const { email, code, name } = z
    .object({
      email: emailSchema,
      code: z.string().regex(/^\d{6}$/),
      name: z.string().trim().max(100).optional(),
    })
    .parse(await c.req.json())
  limit('verify:' + hash(email), 15, 600000)
  await login(c, email, name || email.split('@')[0], { kind: 'email', code })
  return c.json({ ok: true })
})
const redirect = origin + '/api/auth/google/callback'
const client = () => new OAuth2Client(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET, redirect)
auth.post('/google', async (c) => {
  if (!google) return fail('Google sign-in is not configured.', 503)
  const existing = await lookup(getCookie(c, cookie))
  const seed = random()
  setCookie(c, cookie + '-oauth', seed, { ...opts, maxAge: 300 })
  const verifier = mac('pkce', seed)
  const url = client().generateAuthUrl({
    scope: ['openid', 'email', 'profile'],
    prompt: 'select_account',
    state: mac('state', seed, existing?.sid || ''),
    nonce: mac('nonce', seed),
    code_challenge: Buffer.from(hash(verifier), 'hex').toString('base64url'),
    code_challenge_method: CodeChallengeMethod.S256,
  })
  return c.json({ url })
})
auth.get('/google/callback', async (c) => {
  const seed = getCookie(c, cookie + '-oauth')
  deleteCookie(c, cookie + '-oauth', opts)
  try {
    const existing = await lookup(getCookie(c, cookie))
    const { code, state } = c.req.query()
    if (!google || !seed || !code || state !== mac('state', seed, existing?.sid || ''))
      return c.redirect('/login?error=google')
    const oauth = client()
    const { tokens } = await oauth.getToken({ code, codeVerifier: mac('pkce', seed) })
    if (!tokens.id_token) throw Error()
    const p = (
      await oauth.verifyIdToken({ idToken: tokens.id_token, audience: env.GOOGLE_CLIENT_ID })
    ).getPayload()
    if (!p?.sub || !p.email_verified || !('nonce' in p) || p.nonce !== mac('nonce', seed))
      throw Error()
    const email = emailSchema.parse(p.email)
    if (existing) {
      if (existing.user.email !== email || existing.user.linked) throw Error()
      await rows('update cloudx.users set google_sub=$1 where id=$2 and google_sub is null', [
        p.sub,
        existing.user.id,
      ])
    } else {
      if (!email.endsWith('@gmail.com') && !p.hd) {
        const [linked] = await rows('select 1 from cloudx.users where google_sub=$1 and email=$2', [
          p.sub,
          email,
        ])
        if (!linked) return c.redirect('/login?error=link')
      }
      await login(c, email, p.name?.slice(0, 100) || email.split('@')[0], {
        kind: 'google',
        sub: p.sub,
      })
    }
    return c.redirect('/app')
  } catch (e) {
    return c.redirect(
      e instanceof Error && e.message === 'Sign in by email first'
        ? '/login?error=link'
        : '/login?error=google',
    )
  }
})
auth.post('/logout', async (c) => {
  const value = getCookie(c, cookie)
  if (value) {
    const sid = hash(value)
    release(sid)
    await rows('delete from cloudx.sessions where digest=$1', [sid])
  }
  deleteCookie(c, cookie, opts)
  return c.json({ ok: true })
})
