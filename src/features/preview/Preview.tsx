import { useEffect, useRef, useState } from 'react'
import { bridgeSocket } from './socket'
import { api, message } from '@/lib/api'
import frameScript from './frame.ts?worker&url'
import type { Resource } from '@/shared/contracts/preview'

export function Preview({ id }: { id: string }) {
  const container = useRef<HTMLDivElement>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [path, setPath] = useState('/')

  useEffect(() => {
    const controller = new AbortController()
    const { port1, port2 } = new MessageChannel()
    const frame = document.createElement('iframe')
    frame.title = 'Remote application'
    // The remote code runs in an opaque origin. Only this parent holds the
    // authenticated session and chooses which tunnel the frame can access.
    frame.setAttribute('sandbox', 'allow-scripts')
    frame.style.cssText = 'width:100%;height:100%;border:0;background:white'
    frame.srcdoc = `<!doctype html><meta charset="utf-8">
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${location.origin}${frameScript} blob: 'wasm-unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; font-src data: blob:; media-src blob:; form-action 'none'; base-uri 'none'">
      <body><script src="${frameScript}"></script></body>`
    setLoading(true)
    setError('')
    const timer = setTimeout(
      () => setError('Preview timed out. Check that the remote HTTP service is running.'),
      30000,
    )
    port1.onmessage = async ({ data, ports }) => {
      if (data?.ready) {
        clearTimeout(timer)
        setError('')
        setLoading(false)
        return
      }
      if (typeof data?.error === 'string') {
        clearTimeout(timer)
        setError(data.error.slice(0, 300))
        return
      }
      if (typeof data?.path !== 'string') return
      if (ports[0]) {
        bridgeSocket(id, data.path, data.protocols, ports[0], controller.signal)
        return
      }
      if (data.navigate) {
        setPath(data.path)
        return
      }
      if (!Number.isInteger(data.request)) return
      try {
        const result = await api<Resource>(
          'preview/resource/' + id,
          { path: data.path },
          controller.signal,
        )
        port1.postMessage({ request: data.request, result })
      } catch (e) {
        port1.postMessage({ request: data.request, error: message(e) })
      }
    }
    frame.addEventListener('load', () => frame.contentWindow?.postMessage({ path }, '*', [port2]), {
      once: true,
    })
    container.current!.append(frame)
    return () => {
      clearTimeout(timer)
      controller.abort()
      port1.close()
      frame.remove()
    }
  }, [id, path])

  return (
    <main style={{ height: '100dvh' }}>
      <div
        ref={container}
        style={{ height: '100%', display: loading || error ? 'none' : 'block' }}
      />
      {(loading || error) && (
        <div className="center" style={{ flexDirection: 'column', gap: 16 }}>
          <p role={error ? 'alert' : 'status'}>{error || 'Opening preview…'}</p>
          {error && (
            <button className="primary" onClick={() => location.reload()}>
              Retry
            </button>
          )}
        </div>
      )}
    </main>
  )
}
