import type { Identity } from '@/server/core'

type Key = { owner: string; id: string; key: Buffer; until: number }

// A session ID is a digest of a single login token, never an account identifier.
export class VaultSessions {
  private keys = new Map<string, Key>()
  remember(identity: Identity, id: string, key: Buffer) {
    const { sid, user, expires } = identity
    this.lock(sid)
    if (+expires <= Date.now()) {
      key.fill(0)
      return
    }
    this.keys.set(sid, { owner: user.id, id, key, until: +expires })
  }
  get(identity: Identity) {
    const entry = this.keys.get(identity.sid)
    if (!entry || entry.owner !== identity.user.id) return
    if (entry.until <= Date.now() || +identity.expires <= Date.now()) {
      this.lock(identity.sid)
      return
    }
    return entry
  }
  lock(sid: string) {
    this.keys.get(sid)?.key.fill(0)
    this.keys.delete(sid)
  }
  lockAll(owner: string) {
    for (const [sid, k] of this.keys) if (k.owner === owner) this.lock(sid)
  }
  expire() {
    for (const [sid, k] of this.keys) if (k.until <= Date.now()) this.lock(sid)
  }
}
