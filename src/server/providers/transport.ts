import https from 'node:https'
import http from 'node:http'
import { destination } from '@/server/network'
import { forward } from '@/server/preview/proxy'
import type { Remote } from '@/server/ssh/sessions'
import { endpoint, normalize, wire, type Provider, type Generate } from './protocols'

export function adapter(profile: Provider, r: Remote, signal: AbortSignal): Generate {
  return async (input) => {
    const url = endpoint(profile)
    const direct = profile.route === 'direct'
    const hostname = url.hostname.replace(/^\[|\]$/g, '')
    const address = direct ? await destination(hostname, Number(url.port || 443)) : undefined
    const ch = direct ? undefined : await forward(r, Number(url.port || 80))
    const { payload, auth } = wire(profile, input)
    const headers = {
      'content-type': 'application/json',
      'content-length': Buffer.byteLength(payload),
      host: url.host,
      ...auth,
    }
    try {
      const obj = await new Promise<unknown>((resolve, reject) => {
        const opts = { method: 'POST', signal, headers, path: url.pathname }
        const req = address
          ? https.request({
              ...opts,
              hostname: address,
              port: url.port || 443,
              servername: hostname,
              agent: false,
            })
          : http.request({ ...opts, createConnection: () => ch! })
        req.on('response', async (res) => {
          try {
            if (res.statusCode !== 200) {
              res.destroy()
              throw Error()
            }
            let raw = ''
            res.setEncoding('utf8')
            for await (const chunk of res) {
              raw += chunk
              if (raw.length > 300000) throw Error()
            }
            resolve(JSON.parse(raw))
          } catch {
            reject(Error('Invalid provider response'))
          }
        })
        req.on('error', reject)
        req.end(payload)
      })
      return normalize(profile.provider, obj)
    } finally {
      ch?.destroy()
    }
  }
}
