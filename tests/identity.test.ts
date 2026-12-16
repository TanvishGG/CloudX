import { expect, test, vi } from 'vitest'
import { randomBytes } from 'node:crypto'
import { smtpOptions } from '../apps/api/mail'
import { tlsOptions } from '../apps/api/db'
import { mac } from '../apps/api/base'
import { matches } from '../apps/api/auth'
import { derive, seal, open } from '../apps/api/vault'

test('SMTP accepts EMAIL variables and requires validated STARTTLS on submission', () => {
  const settings = smtpOptions({
    EMAIL_HOST: 'smtp.example.org',
    EMAIL_USER: 'user@example.org',
    EMAIL_PASS: 'special*value',
  })
  expect(settings?.from).toBe('user@example.org')
  expect(settings?.transport).toMatchObject({
    port: 587,
    secure: false,
    requireTLS: true,
    tls: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
    auth: { user: 'user@example.org', pass: 'special*value' },
  })
  expect(smtpOptions({ SMTP_USER: 'incomplete', SMTP_HOST: 'smtp.example.org' })).toBeUndefined()
})
test('SMTP supports encrypted port 465 and explicit sender', () => {
  const settings = smtpOptions({
    SMTP_HOST: 'smtp.example.org',
    SMTP_PORT: '465',
    SMTP_USER: 'account',
    SMTP_PASSWORD: 'credential',
    SMTP_FROM: 'team@example.org',
  })
  expect(settings?.transport.secure).toBe(true)
  expect(settings?.from).toBe('team@example.org')
})
test('PostgreSQL defaults to verified TLS and restricts the transport exception', () => {
  const dest = new URL('https://db.example.org:5432/workspace')
  const secure = { rejectUnauthorized: true }
  expect(tlsOptions(dest)).toEqual(secure)
  expect(tlsOptions(dest, 'db.example.org:5432/workspace')).toBe(false)
  for (const target of [
    '*',
    'db.example.org:5432/other',
    'db.example.org:5433/workspace',
    'other.example.org:5432/workspace',
  ])
    expect(tlsOptions(dest, target)).toEqual(secure)
})
test('OTP comparisons bind purpose, mailbox and all six digits', () => {
  vi.stubEnv('AUTH_SECRET', randomBytes(32).toString('hex'))
  try {
    const email = 'one@example.org'
    const digest = mac('otp', email, '001234')
    expect(matches(email, '001234', digest)).toBe(true)
    expect(matches('two@example.org', '001234', digest)).toBe(false)
    expect(matches(email, '1234', digest)).toBe(false)
    expect(matches(email, '001234', mac('nonce', email, '001234'))).toBe(false)
    expect(matches(email, '001234', 'ü'.repeat(64))).toBe(false)
  } finally {
    vi.unstubAllEnvs()
  }
})
test('vault wrapping rejects wrong password, tampering and another owner', async () => {
  const salt = randomBytes(16),
    key = randomBytes(32)
  const correct = await derive('a long test password', salt)
  const wrong = await derive('another test password', salt)
  const wrapped = seal(correct, key, 'owner', 'vault')
  expect(open(correct, wrapped, 'owner', 'vault')).toEqual(key)
  expect(() => open(wrong, wrapped, 'owner', 'vault')).toThrow()
  expect(() => open(correct, wrapped, 'other', 'vault')).toThrow()
  wrapped[15] ^= 1
  expect(() => open(correct, wrapped, 'owner', 'vault')).toThrow()
})
