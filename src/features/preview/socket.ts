// Keep the authenticated WebSocket in the parent. The frame gets one message
// port per socket and can only pick a path on the already forwarded service.
export function bridgeSocket(
  id: string,
  path: string,
  protocols: string | string[],
  channel: MessagePort,
  signal: AbortSignal,
) {
  const address = new URL('/api/preview/socket/' + id, location.origin)
  address.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
  address.searchParams.set('path', path)
  let socket: WebSocket
  try {
    socket = new WebSocket(address, protocols)
  } catch {
    channel.postMessage({ type: 'error' })
    channel.postMessage({ type: 'close', code: 1006 })
    channel.close()
    return
  }
  const close = () => socket.close()
  signal.addEventListener('abort', close, { once: true })
  socket.binaryType = 'arraybuffer'
  socket.onopen = () => channel.postMessage({ type: 'open', protocol: socket.protocol })
  socket.onmessage = (e) => channel.postMessage({ type: 'message', payload: e.data })
  socket.onerror = () => channel.postMessage({ type: 'error' })
  socket.onclose = (e) => {
    signal.removeEventListener('abort', close)
    channel.postMessage({ type: 'close', code: e.code, reason: e.reason, wasClean: e.wasClean })
    channel.close()
  }
  channel.onmessage = ({ data }) => {
    if (data?.close) close()
    else if (socket.readyState === WebSocket.OPEN) socket.send(data)
  }
}
