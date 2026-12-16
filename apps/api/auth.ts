import { Hono, type Context } from 'hono'
import { getCookie, setCookie, deleteCookie } from 'hono/cookie'
import { randomInt, timingSafeEqual } from 'node:crypto'
import { OAuth2Client, CodeChallengeMethod } from 'google-auth-library'
import { smtp, mail } from './mail'
import { z } from 'zod'
import type { Account } from '@cloudx/protocol'
import { rows, transaction } from './db'
import {
  env,
  secure,
  origin,
  random,
  mac,
  hash,
  fail,
  limit,
  release,
  type Identity,
  type ContextVars,
} from './base'

export const cookie = secure ? '__Host-cloudx' : 'cloudx'
const opts = { path: '/', secure, httpOnly: true, sameSite: 'Lax' as const }
const google = !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)
const emailSchema = z.string().trim().toLowerCase().email().max(254)
const life = 12 * 3600
export async function lookup(raw?: string): Promise<Identity | undefined> {
  if (!raw || !/^[-\w]{43}$/.test(raw)) return
  const sid = hash(raw)
  const [rec] = await rows<Account & { expires: Date }>(
    `select u.id,u.email,u.name,u.google_sub is not null as linked,s.expires from cloudx.sessions s join cloudx.users u on s.owner=u.id where s.digest=$1 and s.expires>now()`,
    [sid],
  )
  if (rec) {
    const { expires, ...user } = rec
    return { user, sid, expires }
  }
}
type Method = { kind: 'google'; sub: string } | { kind: 'email'; code: string }
async function login(c: Context, email: string, name: string, method: Method) {
  const token = random()
  const previous = getCookie(c, cookie)
  const old = previous ? hash(previous) : null
  const authenticated = await transaction(async (db) => {
    let owner: string
    if (method.kind === 'google') {
      const { sub } = method
      const [found] = await rows<{ id: string; email: string }>(
        'select id,email from cloudx.users where google_sub=$1',
        [sub],
        db,
      )
      if (found && found.email !== email) fail('Email changed', 403)
      if (found) owner = found.id
      else {
        const [created] = await rows<{ id: string }>(
          'insert into cloudx.users(email,name,google_sub) values($1,$2,$3) on conflict do nothing returning id',
          [email, name, sub],
          db,
        )
        if (!created) fail('Sign in by email first', 409)
        owner = created.id
      }
    } else {
      const [rec] = await rows<{ digest: string }>(
        'select digest from cloudx.challenges where email=$1 and attempts<5 and expires>now() for update',
        [email],
        db,
      )
      if (!rec) return false
      if (!matches(email, method.code, rec.digest)) {
        // Commit the failed attempt before returning the generic authentication error.
        await db.query('update cloudx.challenges set attempts=attempts+1 where email=$1', [email])
        return false
      }
      await db.query('delete from cloudx.challenges where email=$1', [email])
      const [account] = await rows<{ id: string }>(
        'insert into cloudx.users(email,name) values($1,$2) on conflict(email) do update set email=excluded.email returning id',
        [email, name],
        db,
      )
      owner = account.id
    }
    await db.query('delete from cloudx.sessions where digest=$1', [old])
    await db.query(
      "insert into cloudx.sessions(digest,owner,expires) values($1,$2,now()+interval '12 hours')",
      [hash(token), owner],
    )
    await db.query('insert into cloudx.audit(owner,event) values($1,$2)', [
      owner,
      'login.' + method.kind,
    ])
    return true
  })
  if (!authenticated) return fail('Invalid or expired code. Request a new one if needed.', 401)
  if (old) release(old)
  setCookie(c, cookie, token, { ...opts, maxAge: life })
}
export function matches(email: string, code: string, digest: string) {
  const expected = mac('otp', email, code)
  return (
    /^[a-f0-9]{64}$/.test(digest) && timingSafeEqual(Buffer.from(expected), Buffer.from(digest))
  )
}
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
