import http from 'node:http'
import { fail, limit } from '@/server/core'
import { forward, tunnels, type Tunnel } from './proxy'

const maxBytes = 8 * 1024 * 1024

// Only the authenticated parent requests resources. Never return upstream headers,
// HTML or executable content directly on the IDE origin.
export async function resource(host: string, tunnel: Tunnel, path: string, signal: AbortSignal) {
  if (!path.startsWith('/') || path.startsWith('//') || /[^\x21-\x7e]|\\/.test(path))
    return fail('Invalid preview path.')
  limit('preview:' + host, 1200)
  if (tunnel.channels.size >= 32) return fail('Too many preview requests.', 429)
  const channel = await forward(tunnel.remote, tunnel.port).catch(() =>
    fail('Cannot reach the remote HTTP service. Check the port and SSH forwarding settings.', 503),
  )
  if (tunnels.get(host) !== tunnel || signal.aborted || tunnel.channels.size >= 32) {
    channel.destroy()
    return fail('Preview closed.', 404)
  }
  tunnel.channels.add(channel)
  try {
    const reply = await new Promise<http.IncomingMessage>((resolve, reject) => {
      const request = http.get(
        {
          path,
          headers: {
            host: '127.0.0.1:' + tunnel.port,
            connection: 'close',
            'accept-encoding': 'identity',
          },
          createConnection: () => channel,
          signal: AbortSignal.any([
            signal,
            AbortSignal.timeout(20000),
            tunnel.remote.closed.signal,
          ]),
        },
        resolve,
      )
      request.on('error', reject)
    })
    const chunks: Buffer[] = []
    let size = 0
    for await (const chunk of reply) {
      size += chunk.length
      if (size > maxBytes) return fail('Preview resource exceeds 8 MiB.')
      chunks.push(chunk)
    }
    return {
      status: reply.statusCode ?? 502,
      type: reply.headers['content-type'] || 'application/octet-stream',
      location: reply.headers.location,
      body: Buffer.concat(chunks).toString('base64'),
    }
  } finally {
    tunnel.channels.delete(channel)
    channel.destroy()
  }
}
