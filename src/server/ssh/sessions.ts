import type { Client } from 'ssh2'
import { type Workspace } from '@/shared/contracts'
import type { Files } from '@/server/ssh/files'
import { cleanup, fail, type Identity } from '@/server/core'

export type Remote = {
  client: Client
  files: Files
  sid: string
  owner: string
  dbid: string
  info: Workspace
  until: number
  expires: number
  terminals: number
  closed: AbortController
}
export const live = new Map<string, Remote>()
export function getRemote(id: string, identity: Identity) {
  const r = live.get(id)
  if (!r || r.sid !== identity.sid || r.owner !== identity.user.id || !active(r))
    return fail('Workspace disconnected', 404)
  touch(r)
  return r
}
export function active(r: Remote) {
  return !r.closed.signal.aborted && Math.min(r.until, r.expires) > Date.now()
}
export function touch(r: Remote) {
  r.until = Date.now() + 30 * 60000
}
export function close(r: Remote) {
  if (!live.delete(r.info.id)) return
  r.closed.abort()
  r.client.end()
}
export function shutdown() {
  for (const r of live.values()) close(r)
}
cleanup.add((sid) => {
  for (const r of live.values()) if (r.sid === sid) close(r)
})
setInterval(() => {
  for (const r of live.values()) if (!active(r)) close(r)
}, 5000).unref()
