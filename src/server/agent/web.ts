import https from 'node:https'
import { isIP } from 'node:net'
import { Parser } from 'htmlparser2'
import { destination } from '@/server/network'
import { fail } from '@/server/core'

export function webUrl(raw: string) {
  const url = new URL(raw)
  if (
    url.protocol !== 'https:' ||
    url.port ||
    url.username ||
    url.password ||
    !url.hostname.includes('.') ||
    isIP(url.hostname) ||
    url.hostname.includes(':') ||
    raw.length > 1200 ||
    /[\x00-\x1f]/.test(raw) ||
    /(?:password|authorization|secret|token|api[_-]?key|signature|credential)=/i.test(
      decodeURIComponent(url.href),
    )
  )
    return fail('Only public HTTPS pages without credentials are allowed.', 403)
  url.hash = ''
  return url
}

export function extractPage(source: string, base: URL) {
  const skip = new Set(['script', 'style', 'svg', 'template', 'noscript', 'iframe', 'form'])
  const links = new Set<string>()
  const text: string[] = []
  let hidden = 0
  const parser = new Parser({
    onopentag(tag, attrs) {
      if (skip.has(tag)) hidden++
      if (!hidden && tag === 'a' && attrs.href && links.size < 24 && !attrs.href.startsWith('#')) {
        try {
          const link = webUrl(new URL(attrs.href, base).href)
          if (link.origin === base.origin) links.add(link.href)
        } catch {
          /* Ignore non-page links. */
        }
      }
    },
    onclosetag(tag) {
      if (skip.has(tag)) hidden = Math.max(0, hidden - 1)
    },
    ontext(value) {
      if (!hidden) text.push(value)
    },
  })
  parser.end(source)
  return text.join(' ').replace(/\s+/g, ' ').trim() + '\nLinks\n' + [...links].join('\n')
}

export async function readPage(raw: string, parent: AbortSignal) {
  let url = webUrl(raw)
  const signal = AbortSignal.any([parent, AbortSignal.timeout(14000)])
  for (let hop = 0; hop < 4; hop++) {
    signal.throwIfAborted()
    const address = await destination(url.hostname, 443)
    signal.throwIfAborted()
    const response = await new Promise<import('node:http').IncomingMessage>((resolve, reject) => {
      https
        .get(
          {
            hostname: address,
            servername: url.hostname,
            port: 443,
            agent: false,
            signal,
            headers: {
              host: url.hostname,
              accept: 'text/html,text/plain,text/markdown,application/json',
              'user-agent': 'CloudX documentation reader',
            },
            path: url.pathname + url.search,
            maxHeaderSize: 16384,
          },
          resolve,
        )
        .on('error', reject)
    })
    try {
      if (
        [301, 302, 303, 307, 308].includes(response.statusCode ?? 0) &&
        response.headers.location
      ) {
        url = webUrl(new URL(response.headers.location, url).href)
        continue
      }
      const type = response.headers['content-type']?.split(';')[0].trim().toLowerCase()
      if (
        response.statusCode !== 200 ||
        !type ||
        !['text/html', 'text/plain', 'text/markdown', 'application/json'].includes(type)
      )
        return fail('The public page was unavailable or not text.')
      let content = ''
      response.setEncoding('utf8')
      for await (const chunk of response) {
        content += chunk
        if (content.length > 1200000) return fail('Web page exceeds the size limit.')
      }
      return { url: url.href, content: type === 'text/html' ? extractPage(content, url) : content }
    } finally {
      response.destroy()
    }
  }
  return fail('Too many redirects.')
}
