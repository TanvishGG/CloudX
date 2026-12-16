import { type Context } from 'hono'
import { getCookie, setCookie } from 'hono/cookie'
import { timingSafeEqual } from 'node:crypto'
import type { Account } from '@/shared/contracts'
import { rows, transaction } from '@/server/db/client'
import { secure, random, mac, hash, fail, release, type Identity } from '@/server/core'

export const cookie = secure ? '__Host-cloudx' : 'cloudx'
export const opts = { path: '/', secure, httpOnly: true, sameSite: 'Lax' as const }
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
export async function login(c: Context, email: string, name: string, method: Method) {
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
export function readCookie(header: string | undefined, key: string) {
  return header
    ?.split(';')
    .map((p) => p.trim())
    .find((p) => p.startsWith(key + '='))
    ?.slice(key.length + 1)
}
