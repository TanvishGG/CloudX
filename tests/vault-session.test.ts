import { test, expect, vi, afterEach } from 'vitest'
import { randomBytes } from 'node:crypto'
import { VaultSessions } from '../apps/api/vault-session'
const identity = (sid: string, id = 'owner') => ({
  sid,
  expires: new Date(Date.now() + 12 * 3600000),
  user: { id, name: 'Test', email: 'test@example.org', linked: false },
})
afterEach(() => {
  vi.useRealTimers()
})
test('vault survives idle time for the full sign-in, then clears its key', () => {
  vi.useFakeTimers()
  const keys = new VaultSessions(),
    login = identity('A'),
    key = randomBytes(32)
  keys.remember(login, 'vault', key)
  vi.setSystemTime(+login.expires - 1)
  keys.expire()
  expect(keys.get(login)?.key).toBe(key)
  expect(keys.get(identity('B'))).toBeUndefined()
  expect(keys.get(identity('A', 'other'))).toBeUndefined()
  vi.setSystemTime(login.expires)
  expect(keys.get(login)).toBeUndefined()
  expect(key.equals(Buffer.alloc(32))).toBe(true)
})
test('manual lock, rotation and logout remain isolated by session and owner', () => {
  const sessions = new VaultSessions(),
    a = identity('A'),
    b = identity('B'),
    c = identity('C', 'other')
  for (const x of [a, b, c]) sessions.remember(x, x.sid, randomBytes(32))
  sessions.lock(a.sid)
  expect(sessions.get(a)).toBeUndefined()
  expect(sessions.get(b)).toBeDefined()
  sessions.lockAll(a.user.id)
  expect(sessions.get(b)).toBeUndefined()
  expect(sessions.get(c)).toBeDefined()
})
