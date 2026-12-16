import { Client, type ClientChannel, type SFTPWrapper } from 'ssh2'
import { createHash, randomUUID } from 'node:crypto'
import { Hono } from 'hono'
import { z } from 'zod'
import { path, ssh, type Workspace } from '@cloudx/protocol'
import { canonical, Files, call, maxFile } from './files'
import { retrieve } from './vault'
import { rows, transaction } from './db'
import { cleanup, limit, fail, type ContextVars, type Identity } from './base'
import { destination } from './network'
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
const probe =
  'uname -sm; df -h . | tail -1; head -1 /proc/meminfo 2>/dev/null; for t in sh bash zsh fish git node python3 java go rustc gcc clang rg fd tmux npm pnpm yarn pip cargo apt apk dnf typescript-language-server pyright-langserver gopls rust-analyzer debugpy lldb-dap; do command -v "$t" || :; done'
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
const live = new Map<string, Remote>()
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
export const remote = new Hono<ContextVars>()
remote.get('/recent', async (c) =>
  c.json(
    await rows('select host,port,username,root from cloudx.workspaces where owner=$1 limit 100', [
      c.get('identity').user.id,
    ]),
  ),
)
remote.post('/connect', async (c) => {
  const identity = c.get('identity'),
    owner = identity.user.id
  limit('ssh:' + owner, 12)
  if (live.size >= 100 || [...live.values()].filter((r) => r.owner === owner).length >= 5)
    return fail('Workspace limit reached.', 429)
  const { value, saved, root, trust } = z
    .object({
      value: ssh.optional(),
      saved: z.uuid().optional(),
      root: path,
      trust: z.string().max(128).optional(),
    })
    .parse(await c.req.json())
  const profile = ssh.parse(saved ? await retrieve(identity, saved) : value)
  const { host, port, username } = profile
  const address = await destination(host, port)
  limit('ssh-destination:' + address, 60)
  const [known] = await rows<{ fingerprint: string }>(
    'select fingerprint from cloudx.hosts where owner=$1 and host=$2 and port=$3',
    [owner, host, port],
  )
  const expected = trust ?? known?.fingerprint
  const client = await dial(address, profile, expected).catch(() =>
    fail('SSH connection failed. Check credentials and host.', 400),
  )
  if (typeof client === 'string')
    return c.json({ fingerprint: client, previous: known?.fingerprint })
  try {
    const s = await call<SFTPWrapper>((cb) => client.sftp(cb))
    const dir = await canonical(s, root || '.')
    const files = new Files(s, dir, host + ':' + port)
    if (!(await files.stat(dir))?.isDirectory()) throw fail('Select a directory.')
    const capabilities = await execute(client, probe, undefined, 6000)
      .then((t) => t.output)
      .catch(() => 'Shell discovery unavailable')
    const dbid = await transaction(async (db) => {
      await db
        .query(
          'insert into cloudx.hosts(owner,host,port,fingerprint) values($1,$2,$3,$4) on conflict(owner,host,port) do update set fingerprint=excluded.fingerprint where cloudx.hosts.fingerprint=$5',
          [owner, host, port, expected, known?.fingerprint ?? null],
        )
        .then((result) => {
          if (!result.rowCount) fail('Host trust changed during connection.', 409)
        })
      const [w] = await rows<{ id: string }>(
        'insert into cloudx.workspaces(owner,host,port,username,root) values($1,$2,$3,$4,$5) on conflict(owner,host,port,username,root) do update set root=excluded.root returning id',
        [owner, host, port, username, dir],
        db,
      )
      await db.query('insert into cloudx.audit(owner,event) values($1,$2)', [
        owner,
        trust ? 'ssh.trust' : 'ssh.connect',
      ])
      return w.id
    })
    const info = { id: randomUUID(), root: dir, host, username, capabilities }
    const r: Remote = {
      client,
      info,
      files,
      owner,
      dbid,
      sid: identity.sid,
      expires: +identity.expires,
      until: 0,
      terminals: 0,
      closed: new AbortController(),
    }
    live.set(info.id, r)
    touch(r)
    client.once('close', () => close(r))
    s.on('error', () => close(r))
    s.once('close', () => close(r))
    return c.json(info)
  } catch (e) {
    client.end()
    throw e
  }
})
const fileOp = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('list'),
    path,
    offset: z.number().int().min(0).max(50000).default(0),
  }),
  z.object({ action: z.literal('read'), path }),
  z.object({
    action: z.literal('save'),
    path,
    text: z.string().max(maxFile),
    version: z.string().nullable(),
  }),
  z.object({
    action: z.enum(['mkdir', 'delete', 'move', 'copy']),
    path,
    to: path.optional(),
    version: z.string().optional(),
  }),
  z.object({
    action: z.literal('git'),
    operation: z.enum(['status', 'diff', 'log', 'staged', 'branches']),
  }),
  z.object({ action: z.literal('disconnect') }),
])
export const git = {
  status: 'status --short --branch',
  diff: 'diff --no-ext-diff --no-textconv',
  staged: 'diff --cached --no-ext-diff --no-textconv',
  log: 'log -25 --oneline',
  branches: 'branch --all',
}
remote.post('/:id/files', async (c) => {
  const r = getRemote(c.req.param('id'), c.get('identity'))
  const op = fileOp.parse(await c.req.json())
  switch (op.action) {
    case 'disconnect':
      close(r)
      break
    case 'git':
      return c.json(
        await execute(
          r.client,
          'cd ' +
            quote(r.info.root) +
            ' && git -c core.fsmonitor=false --no-pager ' +
            git[op.operation],
        ),
      )
    case 'list':
      return c.json(await r.files.list(op.path, op.offset))
    case 'read':
      return c.json(await r.files.read(op.path))
    case 'save':
      return c.json(await r.files.save(op.path, op.text, op.version))
    default:
      await r.files.manage(op.action, op.path, op.to, op.version)
  }
  return c.json({ ok: true })
})
export type { ClientChannel, SFTPWrapper } from 'ssh2'
