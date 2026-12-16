import { createHash, randomBytes, createHmac } from 'node:crypto'
import { HTTPException } from 'hono/http-exception'
import type { Account } from '@/shared/contracts'
export const env = process.env
export const origin = env.APP_ORIGIN || 'http://localhost:3000'
export const secure = origin.startsWith('https://')
if (
  new URL(origin).origin !== origin ||
  (!secure && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))
)
  throw Error('Invalid application origin')
export const fail = (
  message: string,
  status: 400 | 401 | 403 | 404 | 409 | 429 | 503 = 400,
): never => {
  throw new HTTPException(status, { message })
}
export const hash = (s: string | Buffer) => createHash('sha256').update(s).digest('hex')
export const random = () => randomBytes(32).toString('base64url')
export function mac(...data: string[]) {
  if (!env.AUTH_SECRET || env.AUTH_SECRET.length < 32) throw Error('Missing auth secret')
  return createHmac('sha256', env.AUTH_SECRET).update(JSON.stringify(data)).digest('hex')
}
export type Identity = { user: Account; sid: string; expires: Date }
export type ContextVars = { Variables: { identity: Identity } }
const buckets = new Map<string, { until: number; n: number }>()
export function limit(key: string, max: number, ms = 60000) {
  const existing = buckets.get(key)
  if (existing && existing.until > Date.now()) {
    if (++existing.n > max) fail('Too many requests. Try again later.', 429)
    return
  }
  if (buckets.size > 20000) fail('Service busy', 503)
  buckets.set(key, { n: 1, until: Date.now() + ms })
}
setInterval(() => {
  for (const [k, v] of buckets) if (v.until < Date.now()) buckets.delete(k)
}, 60000).unref()
export const cleanup = new Set<(sid: string) => void>()
export function release(sid: string) {
  for (const fn of cleanup) fn(sid)
}
