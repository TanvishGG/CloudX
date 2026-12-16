import { randomBytes, randomUUID } from 'node:crypto'
import { Hono } from 'hono'
import { z } from 'zod'
import { credential } from '@/shared/contracts'
import { fail, limit, type ContextVars } from '@/server/core'
import { rows } from '@/server/db/client'
import { open, seal, derive, params } from '@/server/vault/crypto'
import { keys, unlocked, describeRecord, type EncryptedRecord } from '@/server/vault/credentials'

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
