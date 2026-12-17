import { connect, load, localUrl, moduleScript } from './requests'
import './FrameSocket'
import 'es-module-shims'

async function asset(path: string, parent: string) {
  if (/^(data:|blob:|#)/.test(path)) return path
  const response = await load(path, parent)
  return URL.createObjectURL(await response.blob())
}

async function stylesheet(text: string, parent: string) {
  const references = [...text.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi)]
  const urls = await Promise.all(references.map((m) => asset(m[1], parent).catch(() => 'data:,')))
  let i = 0
  return text.replace(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi, () => `url("${urls[i++]}")`)
}

async function render(channel: MessagePort, path: string) {
  const response = await load(path)
  const type = response.headers.get('content-type') || ''
  if (!type.includes('text/html')) {
    const pre = document.createElement('pre')
    pre.textContent = await response.text()
    document.body.replaceChildren(pre)
    return
  }
  const page = new DOMParser().parseFromString(await response.text(), 'text/html')
  const parent = localUrl(page.querySelector('base')?.getAttribute('href') || '', response.url).href
  const scripts = [...page.querySelectorAll('script')]
  page
    .querySelectorAll('script,base,meta[http-equiv],iframe,object,embed')
    .forEach((node) => node.remove())
  await Promise.all(
    [...page.querySelectorAll('link[rel="stylesheet"],style')].map(async (node) => {
      const style = page.createElement('style')
      const href = node.getAttribute('href')
      try {
        const css = href ? await load(href, parent) : null
        style.textContent = await stylesheet(
          css ? await css.text() : node.textContent || '',
          css?.url || parent,
        )
        node.replaceWith(style)
      } catch {
        node.remove()
      }
    }),
  )
  page.querySelectorAll('link').forEach((node) => node.remove())
  document.head.append(...page.head.childNodes)
  // Resolve static images before mounting, so the browser never requests
  // the remote paths from the IDE's own host.
  const initialImages = [...page.querySelectorAll<HTMLImageElement>('img[src]')].map((image) => {
    const src = image.getAttribute('src')!
    image.removeAttribute('src')
    image.removeAttribute('srcset')
    return { image, src }
  })
  document.body.replaceWith(page.body)
  for (const attr of page.documentElement.attributes)
    document.documentElement.setAttribute(attr.name, attr.value)
  document.addEventListener('click', (event) => {
    const anchor = event.target instanceof Element && event.target.closest('a[href]')
    if (!anchor || event.defaultPrevented) return
    event.preventDefault()
    const href = anchor.getAttribute('href')!
    if (href.startsWith('#')) {
      document.getElementById(href.slice(1))?.scrollIntoView()
      return
    }
    const url = localUrl(href, parent)
    channel.postMessage({ navigate: true, path: url.pathname + url.search })
  })
  const images = async (image: HTMLImageElement) => {
    const src = image.getAttribute('src')
    if (!src || /^(data:|blob:)/.test(src)) return
    image.removeAttribute('srcset')
    try {
      image.src = await asset(src, parent)
    } catch {
      image.removeAttribute('src')
    }
  }
  const observer = new MutationObserver((changes) => {
    for (const change of changes) {
      if (change.type === 'attributes' && change.target instanceof HTMLImageElement)
        void images(change.target)
      for (const node of change.addedNodes)
        if (node instanceof Element) {
          if (node instanceof HTMLImageElement) void images(node)
          node.querySelectorAll('img').forEach(images)
        }
    }
  })
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['src'],
  })
  for (const { image, src } of initialImages) {
    void asset(src, parent)
      .then((url) => {
        if (image.isConnected && !image.hasAttribute('src')) image.src = url
      })
      .catch(() => {})
  }
  window.fetch = async (input, options) => {
    const request = input instanceof Request ? input : null
    if ((options?.method ?? request?.method ?? 'GET').toUpperCase() !== 'GET')
      throw Error('Sandbox previews support GET requests only.')
    return load(request?.url ?? String(input), parent)
  }
  for (const script of scripts) {
    const src = script.getAttribute('src')
    if (script.type === 'module') {
      await moduleScript(script.text, src, parent)
    } else if (script.type === 'importmap') {
      window.importShim.addImportMap(JSON.parse(script.text))
    } else if (!script.type || /^(application|text)\/javascript$/i.test(script.type)) {
      const text = src ? await (await load(src, parent)).text() : script.text
      const tag = document.createElement('script')
      tag.src = URL.createObjectURL(new Blob([text], { type: 'text/javascript' }))
      await new Promise<void>((resolve, reject) => {
        tag.onload = () => resolve()
        tag.onerror = () => reject(Error('Could not load preview script.'))
        document.head.append(tag)
      })
    }
  }
  document.dispatchEvent(new Event('DOMContentLoaded'))
  window.dispatchEvent(new Event('load'))
}

window.addEventListener(
  'message',
  (event) => {
    if (event.source !== parent || !event.ports[0]) return
    const channel = event.ports[0]
    connect(channel, event.data.path)
    void render(channel, event.data.path).then(
      () => channel.postMessage({ ready: true }),
      (error) =>
        channel.postMessage({
          error: error instanceof Error ? error.message : 'Unable to load preview.',
        }),
    )
  },
  { once: true },
)
