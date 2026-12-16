import { afterEach, expect, test, vi } from 'vitest'
import { destination, publicAddress } from '../apps/api/network'

afterEach(() => vi.unstubAllEnvs())

test('public SSH needs no operator configuration and supports custom ports', async () => {
  await expect(destination('1.1.1.1', 22)).resolves.toBe('1.1.1.1')
  await expect(destination('2606:4700:4700::1111', 2222)).resolves.toBe('2606:4700:4700::1111')
})

test.each([
  '127.0.0.1',
  '0.0.0.0',
  '192.168.1.10',
  '10.0.0.1',
  '172.31.5.1',
  '100.100.100.200',
  '169.254.169.254',
  '168.63.129.16',
  '::1',
  'fd00::1',
  'fe80::1',
  '::ffff:127.0.0.1',
  '::ffff:10.1.2.3',
  '2001:db8::1',
])('rejects non-public or platform address %s', async (address) => {
  expect(publicAddress(address)).toBe(false)
  await expect(destination(address, 22)).rejects.toMatchObject({ status: 403 })
})

test('protects only the configured service port on a shared public host', async () => {
  vi.stubEnv('DATABASE_URL', 'https://1.1.1.1:5432')
  await expect(destination('1.1.1.1', 5432)).rejects.toMatchObject({ status: 403 })
  await expect(destination('1.1.1.1', 22)).resolves.toBe('1.1.1.1')
})

test('public model endpoints can connect without an operator list', async () => {
  await expect(destination('1.1.1.1', 443)).resolves.toBe('1.1.1.1')
  await expect(destination('127.0.0.1', 443)).rejects.toMatchObject({ status: 403 })
})
