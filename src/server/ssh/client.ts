import { Client, type ClientChannel } from 'ssh2'
import { createHash } from 'node:crypto'
import { z } from 'zod'
import { ssh } from '@/shared/contracts'

export type SSH = z.infer<typeof ssh>
export const fingerprint = (key: Buffer) =>
  'SHA256:' + createHash('sha256').update(key).digest('base64').replace(/=+$/, '')
export function dial(address: string, profile: SSH, expected?: string) {
  return new Promise<Client | string>((resolve, reject) => {
    const client = new Client()
    let seen: string | undefined
    client.on('error', () => {
      client.destroy()
      if (seen && seen !== expected) resolve(seen)
      else reject(new Error('SSH failed'))
    })
    client.once('close', () => {
      if (seen && seen !== expected) resolve(seen)
      else reject(Error('SSH closed'))
    })
    client.once('ready', () => resolve(client))
    client.connect({
      ...profile,
      host: address,
      hostVerifier: (key: Buffer) => {
        seen = fingerprint(key)
        return seen === expected
      },
      keepaliveInterval: 15000,
      keepaliveCountMax: 3,
      readyTimeout: 12000,
    })
  })
}
export const quote = (s: string) => "'" + s.replaceAll("'", "'\\''") + "'"
export function execute(client: Client, cmd: string, signal?: AbortSignal, ms = 30000) {
  return new Promise<{ output: string; code: number | null }>((resolve, reject) => {
    let channel: ClientChannel | undefined,
      done = false
    const stop = () => {
      done = true
      channel?.signal('TERM')
      channel?.close()
      reject(Error('Execution stopped'))
    }
    const timer = setTimeout(stop, ms)
    if (signal?.aborted) {
      clearTimeout(timer)
      stop()
      return
    }
    signal?.addEventListener('abort', stop, { once: true })
    client.exec(cmd, (err, ch) => {
      if (err || done) {
        clearTimeout(timer)
        ch?.close()
        return reject(Error('Command unavailable'))
      }
      channel = ch
      let output = ''
      const append = (b: Buffer) => {
        output += b.toString()
        if (output.length > 65536) stop()
      }
      ch.on('data', append)
      ch.stderr.on('data', append)
      ch.on('error', () => reject(Error('Command failed')))
      ch.on('close', (code: number | null) => {
        clearTimeout(timer)
        signal?.removeEventListener('abort', stop)
        resolve({ output, code: code ?? null })
      })
      ch.end()
    })
  })
}
