import { VaultSessions } from './vault-session'
import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto'
import argon2 from 'argon2'
import { Hono } from 'hono'
import { z } from 'zod'
import { credential, type Saved } from '@cloudx/protocol'
import { cleanup, fail, limit, type ContextVars, type Identity } from './base'
import { rows } from './db'

const params = { memoryCost: 65536, timeCost: 3, parallelism: 1 }
export function seal(key: Buffer, plaintext: Buffer, ...context: string[]) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(Buffer.from(JSON.stringify(['cloudx', 1, ...context])))
  return Buffer.concat([iv, cipher.update(plaintext), cipher.final(), cipher.getAuthTag()])
}
export function open(key: Buffer, data: Buffer, ...context: string[]) {
  const decipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12))
  decipher.setAAD(Buffer.from(JSON.stringify(['cloudx', 1, ...context])))
  decipher.setAuthTag(data.subarray(-16))
  return Buffer.concat([decipher.update(data.subarray(12, -16)), decipher.final()])
}
let deriving = 0
export async function derive(password: string, salt: Buffer) {
  if (deriving >= 3) return fail('Vault busy. Try again shortly.', 429)
  deriving++
  try {
    return await argon2.hash(password, {
      type: argon2.argon2id,
      raw: true,
      hashLength: 32,
      salt,
      ...params,
    })
  } finally {
    deriving--
  }
}
const keys = new VaultSessions()
cleanup.add((sid) => keys.lock(sid))
setInterval(() => keys.expire(), 10000).unref()
function unlocked(identity: Identity) {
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
type EncryptedRecord = { id: string; data: Buffer; kind: string }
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
const password = z.string().min(12).max(256)
const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('create'), password }),
  z.object({ action: z.literal('unlock'), password }),
  z.object({ action: z.literal('change'), password, next: password }),
  z.object({ action: z.literal('lock') }),
  z.object({ action: z.literal('reset'), confirmation: z.literal('DELETE VAULT') }),
  z.object({
    action: z.literal('save'),
    label: z.string().trim().min(1).max(64),
    value: credential,
  }),
  z.object({ action: z.literal('delete'), id: z.uuid() }),
])
export const vault = new Hono<ContextVars>()
vault.get('/', async (c) => {
  const identity = c.get('identity')
  const { user } = identity
  const [v] = await rows('select id from cloudx.vaults where owner=$1', [user.id])
  const active = keys.get(identity)
  const locked = { created: !!v, unlocked: false, saved: [] }
  if (!v || !active || active.id !== v.id) return c.json(locked)
  const records = await rows<EncryptedRecord & { label: string }>(
    'select id,label,kind,data from cloudx.credentials where owner=$1 and vault=$2 order by lower(label),id',
    [user.id, active.id],
  )
  if (keys.get(identity) !== active) return c.json(locked)
  const saved = records.map((rec) => describeRecord(active, rec))
  // Older credentials did not include a folder. Only infer it if there is a single match.
  if (saved.some((s) => s.kind === 'ssh' && !s.root)) {
    const folders = await rows<{ host: string; port: number; username: string; root: string }>(
      'select host,port,username,min(root) as root from cloudx.workspaces where owner=$1 group by host,port,username having count(*)=1',
      [user.id],
    )
    if (keys.get(identity) !== active) return c.json(locked)
    for (const entry of saved) {
      if (entry.kind !== 'ssh' || entry.root) continue
      entry.root =
        folders.find(
          (f) => f.host === entry.host && f.username === entry.username && f.port === entry.port,
        )?.root ?? ''
    }
  }
  return c.json({ created: true, unlocked: true, saved })
})
vault.post('/', async (c) => {
  const identity = c.get('identity')
  const {
    user: { id: owner },
    sid,
  } = identity
  const op = schema.parse(await c.req.json())
  if (op.action === 'lock') keys.lock(sid)
  else if (op.action === 'reset') {
    await rows('delete from cloudx.vaults where owner=$1', [owner])
    keys.lockAll(owner)
  } else if (op.action === 'delete') {
    const k = unlocked(identity)
    await rows('delete from cloudx.credentials where owner=$1 and vault=$2 and id=$3', [
      owner,
      k.id,
      op.id,
    ])
  } else if (op.action === 'save') {
    const k = unlocked(identity)
    const id = randomUUID()
    const data = seal(k.key, Buffer.from(JSON.stringify(op.value)), owner, k.id, id, op.value.kind)
    await rows(
      `insert into cloudx.credentials(owner,vault,id,kind,label,data) values($1,$2,$3,$4,$5,$6)
 on conflict(owner,kind,label) do update set data=excluded.data,id=excluded.id`,
      [owner, k.id, id, op.value.kind, op.label, data],
    )
  } else {
    limit('vault:' + owner, 6, 300000)
    const [v] = await rows<{ id: string; salt: Buffer; wrapped: Buffer; version: number }>(
      'select id,salt,wrapped,version from cloudx.vaults where owner=$1',
      [owner],
    )
    if ((op.action === 'create') === !!v || (v && v.version !== 1))
      return fail('Check vault status.', 409)
    const id = v?.id ?? randomUUID()
    const salt = v?.salt ?? randomBytes(16)
    const derived = await derive(op.password, salt)
    let key: Buffer
    try {
      key = v ? open(derived, v.wrapped, owner, id) : randomBytes(32)
      if (!v)
        await rows(
          'insert into cloudx.vaults(owner,id,salt,wrapped,version,params) values($1,$2,$3,$4,1,$5)',
          [owner, id, salt, seal(derived, key, owner, id), params],
        )
    } catch {
      return fail('Could not open vault. Check the password.', 403)
    } finally {
      derived.fill(0)
    }
    if (op.action === 'change') {
      const newSalt = randomBytes(16)
      const next = await derive(op.next, newSalt)
      try {
        const result = await rows(
          'update cloudx.vaults set salt=$1,wrapped=$2 where owner=$3 and wrapped=$4 returning id',
          [newSalt, seal(next, key, owner, id), owner, v.wrapped],
        )
        if (!result.length) return fail('Vault changed. Try again.', 409)
        keys.lockAll(owner)
      } finally {
        next.fill(0)
      }
    }
    keys.remember(identity, id, key)
  }
  await rows('insert into cloudx.audit(owner,event) values($1,$2)', [owner, 'vault.' + op.action])
  return c.json({ ok: true })
})
