import { env, fail, origin } from '@/server/core'

const app = new URL(origin)
const configured = env.PREVIEW_DOMAIN?.trim().toLowerCase().replace(/^\*\./, '')
const local = !configured && app.protocol === 'http:'
const suffix = local ? 'localhost' + (app.port ? ':' + app.port : '') : configured

export function previewHost(host?: string) {
  return !!suffix && host !== app.host && !!host?.endsWith('.' + suffix)
}

export function previewAddress(id: string) {
  if (!suffix) return { host: id, base: origin + '/preview/' + id, sandbox: true }
  if (
    configured &&
    (!/^[a-z0-9.-]+$/.test(configured) ||
      app.hostname === configured ||
      app.hostname.endsWith('.' + configured))
  )
    return fail(
      'Set PREVIEW_DOMAIN to a separate wildcard hostname, or leave it blank for sandboxed previews.',
      503,
    )
  const host = id + '.' + suffix
  return { host, base: (local ? 'http://' : 'https://') + host, sandbox: false }
}
