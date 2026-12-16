import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import ip from 'ipaddr.js'
import { env, fail, origin } from '@/server/core'

export function publicAddress(address: string) {
  if (!isIP(address) || address.includes('%') || !ip.isValid(address)) return false
  const parsed = ip.parse(address)
  if (parsed.range() !== 'unicast') return false
  if (parsed instanceof ip.IPv6) return parsed.match(ip.IPv6.parse('2000::'), 3)
  // Azure's platform virtual IP falls outside the usual special-use ranges.
  return parsed.toString() !== '168.63.129.16'
}

async function resolve(host: string) {
  const results = await lookup(host, { all: true }).catch(() => [])
  if (!results.length) return fail('Unable to resolve the server address.')
  return results.map(({ address }) => address)
}

function protectedHosts(port: number) {
  const hosts = new Set<string>()
  function addUrl(url: URL, defaultPort: number) {
    if (Number(url.port || defaultPort) === port) hosts.add(url.hostname.replace(/^\[|\]$/g, ''))
  }
  const app = new URL(origin)
  addUrl(app, app.protocol === 'https:' ? 443 : 80)
  if (env.DATABASE_URL) addUrl(new URL(env.DATABASE_URL), 5432)
  const smtp = env.SMTP_HOST || env.EMAIL_HOST
  if (smtp && port === Number(env.SMTP_PORT || 587)) hosts.add(smtp)
  return hosts
}

export async function destination(host: string, port: number) {
  // Check every DNS result, then give the transport one validated numeric address.
  const answers = await resolve(host)
  if (!answers.every(publicAddress)) return fail('Only public server addresses are allowed.', 403)

  const addresses = answers.map((address) => ip.parse(address).toString())
  for (const service of protectedHosts(port)) {
    const reserved = await resolve(service)
    if (reserved.some((address) => addresses.includes(ip.process(address).toString())))
      return fail('This endpoint is reserved for CloudX services.', 403)
  }
  return addresses[0]
}
