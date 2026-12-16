import { type SFTPWrapper } from 'ssh2'
import { randomUUID } from 'node:crypto'
import { Hono } from 'hono'
import { z } from 'zod'
import { path, ssh } from '@/shared/contracts'
import { canonical, Files, call, maxFile } from '@/server/ssh/files'
import { retrieve } from '@/server/vault/credentials'
import { rows, transaction } from '@/server/db/client'
import { limit, fail, type ContextVars } from '@/server/core'
import { destination } from '@/server/network'
import { live, getRemote, close, touch, type Remote } from '@/server/ssh/sessions'
import { dial, execute, quote } from '@/server/ssh/client'

const probe =
  'uname -sm; df -h . | tail -1; head -1 /proc/meminfo 2>/dev/null; for t in sh bash zsh fish git node python3 java go rustc gcc clang rg fd tmux npm pnpm yarn pip cargo apt apk dnf typescript-language-server pyright-langserver gopls rust-analyzer debugpy lldb-dap; do command -v "$t" || :; done'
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
