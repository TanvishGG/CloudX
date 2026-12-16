import { VaultSessions } from '@/server/vault/sessions'
import { credential, type Saved } from '@/shared/contracts'
import { cleanup, fail, type Identity } from '@/server/core'
import { rows } from '@/server/db/client'
import { open } from '@/server/vault/crypto'

export const keys = new VaultSessions()
cleanup.add((sid) => keys.lock(sid))
setInterval(() => keys.expire(), 10000).unref()
export function unlocked(identity: Identity) {
  return keys.get(identity) ?? fail('Unlock the vault first.', 403)
}
export async function retrieve(identity: Identity, id: string) {
  const k = unlocked(identity)
  const [rec] = await rows<{ data: Buffer; kind: string }>(
    'select kind,data from cloudx.credentials where owner=$1 and vault=$2 and id=$3',
    [k.owner, k.id, id],
  )
  if (!rec) return fail('Credential unavailable', 404)
  return readRecord(k, { ...rec, id })
}

type RecordKey = { owner: string; id: string; key: Buffer }
export type EncryptedRecord = { id: string; data: Buffer; kind: string }
function readRecord(k: RecordKey, rec: EncryptedRecord) {
  const clear = open(k.key, rec.data, k.owner, k.id, rec.id, rec.kind)
  try {
    return credential.parse(JSON.parse(clear.toString()))
  } finally {
    clear.fill(0)
  }
}
// Project only display fields. Never serialize a decrypted record or the full API URL.
export function describeRecord(k: RecordKey, rec: EncryptedRecord & { label: string }): Saved {
  const { id, label } = rec
  try {
    const value = readRecord(k, rec)
    if (value.kind === 'ssh') {
      const { host, username, port, root = '' } = value
      return { id, label, kind: 'ssh', host, username, port, root }
    }
    const { provider, model, route } = value
    return { id, label, kind: 'ai', provider, model, route, endpoint: new URL(value.base).host }
  } catch {
    // A damaged record must still be removable without breaking the rest of the list.
    return { id, label, kind: 'unavailable' }
  }
}
