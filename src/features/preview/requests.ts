import type { Resource } from '@/shared/contracts/preview'

// A virtual base resolves relative paths without exposing the CloudX origin.
let base = new URL('http://127.0.0.1/')
let port: MessagePort
let sequence = 0
const pending = new Map<
  number,
  { resolve: (value: Resource) => void; reject: (error: Error) => void }
>()
const inlineModules = new Map<string, string>()

export function connect(channel: MessagePort, path: string) {
  base = new URL(path, base)
  port = channel
  port.onmessage = ({ data }) => {
    const request = pending.get(data.request)
    if (!request) return
    pending.delete(data.request)
    if (data.error) request.reject(Error(data.error))
    else request.resolve(data.result)
  }
}

export function localUrl(path: string, parent = base.href) {
  const url = new URL(path, parent)
  if (!['127.0.0.1', 'localhost'].includes(url.hostname) || url.protocol !== 'http:')
    throw Error('The sandbox preview can only load resources from the forwarded server.')
  return url
}

export async function load(path: string, parent = base.href): Promise<Response> {
  let url = localUrl(path, parent)
  for (let hop = 0; hop < 6; hop++) {
    const request = ++sequence
    const data = await new Promise<Resource>((resolve, reject) => {
      pending.set(request, { resolve, reject })
      port.postMessage({ request, path: url.pathname + url.search })
    })
    if (data.location && [301, 302, 303, 307, 308].includes(data.status)) {
      url = localUrl(data.location, url.href)
      continue
    }
    const bytes = Uint8Array.from(atob(data.body), (c) => c.charCodeAt(0))
    const response = new Response([204, 205, 304].includes(data.status) ? null : bytes, {
      status: data.status,
      headers: { 'Content-Type': data.type },
    })
    Object.defineProperty(response, 'url', { value: url.href })
    return response
  }
  throw Error('Too many redirects in the remote application.')
}

export async function moduleScript(source: string, src: string | null, parent: string) {
  const url = src ? localUrl(src, parent).href : parent + '#inline-' + inlineModules.size
  if (!src) inlineModules.set(url, source)
  await window.importShim(url)
}

window.esmsInitOptions = {
  shimMode: true,
  nativePassthrough: false,
  async fetch(input) {
    const url = String(input)
    const inline = inlineModules.get(url)
    if (inline === undefined) return load(url)
    const response = new Response(inline, { headers: { 'content-type': 'text/javascript' } })
    Object.defineProperty(response, 'url', { value: url })
    return response
  },
}

export function openSocket(
  address: string | URL,
  protocols: string | string[],
  socket: MessagePort,
) {
  const url = new URL(address, base)
  if (!['localhost', '127.0.0.1'].includes(url.hostname))
    throw Error('Socket outside the forwarded service.')
  port.postMessage({ path: url.pathname + url.search, protocols }, [socket])
  return url.href
}
