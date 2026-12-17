import { openSocket } from './requests'

class FrameSocket extends EventTarget {
  static readonly CONNECTING = 0
  static readonly OPEN = 1
  static readonly CLOSING = 2
  static readonly CLOSED = 3
  readonly CONNECTING = 0
  readonly OPEN = 1
  readonly CLOSING = 2
  readonly CLOSED = 3
  readonly url: string
  readonly bufferedAmount = 0
  readonly extensions = ''
  binaryType: BinaryType = 'blob'
  readyState: WebSocket['readyState'] = 0
  protocol = ''
  onopen: WebSocket['onopen'] = null
  onmessage: WebSocket['onmessage'] = null
  onerror: WebSocket['onerror'] = null
  onclose: WebSocket['onclose'] = null
  private channel: MessagePort

  constructor(address: string | URL, protocols: string | string[] = []) {
    super()
    const { port1, port2 } = new MessageChannel()
    this.channel = port1
    port1.onmessage = ({ data }) => {
      let event: Event
      switch (data.type) {
        case 'open':
          this.readyState = this.OPEN
          this.protocol = data.protocol
          event = new Event('open')
          this.onopen?.call(this, event)
          break
        case 'message': {
          const body =
            this.binaryType === 'blob' && data.payload instanceof ArrayBuffer
              ? new Blob([data.payload])
              : data.payload
          const message = new MessageEvent('message', { data: body })
          this.onmessage?.call(this, message)
          event = message
          break
        }
        case 'close': {
          this.readyState = this.CLOSED
          const closed = new CloseEvent('close', data)
          this.onclose?.call(this, closed)
          event = closed
          this.channel.close()
          break
        }
        default:
          event = new Event('error')
          this.onerror?.call(this, event)
      }
      this.dispatchEvent(event)
    }
    this.url = openSocket(address, protocols, port2)
  }
  send(data: string | ArrayBufferLike | Blob | ArrayBufferView) {
    if (this.readyState === this.CONNECTING)
      throw new DOMException('Connecting', 'InvalidStateError')
    if (this.readyState === this.OPEN) this.channel.postMessage(data)
  }
  close() {
    if (this.readyState >= this.CLOSING) return
    this.readyState = this.CLOSING
    this.channel.postMessage({ close: true })
  }
}
window.WebSocket = FrameSocket
