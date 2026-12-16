import { test, expect } from 'vitest'
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises'
import { userInfo } from 'node:os'
import { execFileSync, spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { createServer } from 'node:http'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { createPlan, advance, writeChange, addRound, authorizeAction } from '../apps/api/agent-loop'
import { dial, execute } from '../apps/api/remote'
import { Files, call } from '../apps/api/files'
import type { SFTPWrapper, ClientChannel } from '../apps/api/remote'
test.runIf(process.env.TEST_SSH === '1')(
  'isolated OpenSSH host key, SFTP, exec, PTY and forwarding',
  async () => {
    const root = await mkdtemp(process.cwd() + '/.cloudx-ssh-')
    const key = root + '/key'
    const port = 30000 + Math.floor(Math.random() * 20000)
    execFileSync('ssh-keygen', ['-q', '-t', 'ed25519', '-f', key, '-N', ''])
    await writeFile(
      root + '/config',
      [
        'ListenAddress 127.0.0.1',
        'Port ' + port,
        'HostKey ' + key,
        'AuthorizedKeysFile ' + key + '.pub',
        'PasswordAuthentication no',
        'KbdInteractiveAuthentication no',
        'UsePAM no',
        'PidFile ' + root + '/pid',
        'Subsystem sftp internal-sftp',
        'AllowUsers ' + userInfo().username,
        'PermitOpen 127.0.0.1:*',
      ].join('\n') + '\n',
    )
    const proc = spawn('/usr/sbin/sshd', ['-D', '-e', '-f', root + '/config'], {
      stdio: ['ignore', 'ignore', 'inherit'],
    })
    const app = createServer((_req, res) => res.end('preview'))
    try {
      await delay(350)
      const profile = {
        kind: 'ssh' as const,
        host: '127.0.0.1',
        username: userInfo().username,
        port,
        privateKey: await readFile(key, 'utf8'),
      }
      const seen = await dial(profile.host, profile)
      if (typeof seen !== 'string') throw Error('Unverified host connected')
      expect(seen).toMatch(/^SHA256:/)
      expect(await dial(profile.host, profile, 'wrong')).toBe(seen)
      const client = await dial(profile.host, profile, seen)
      if (typeof client === 'string') throw Error('SSH unavailable')
      try {
        const s = await call<SFTPWrapper>((cb) => client.sftp(cb))
        const files = new Files(s, root, 'test')
        const doc = await files.save('example', 'hello', null)
        expect((await files.list('')).entries.some((x) => x.name === 'example')).toBe(true)
        const changed = await files.save('example', 'world', doc.version)
        expect(changed.text).toBe('world')
        await expect(files.save('example', 'stale', doc.version)).rejects.toThrow('changed')
        expect((await execute(client, 'printf abc')).output).toBe('abc')
        // Run two approved steps against the real SFTP fixture and rewind each version.
        const name = 'sum.ts'
        const original = await files.save(name, 'export const sum = 2 - 1', null)
        const versions = new Map([[name, original.version]])
        const plan = createPlan('run', {
          mode: 'Agent',
          task: 'update sum',
          maxRounds: 8,
          autoApprove: true,
        })
        for (const [find, replace] of [
          ['-', '+'],
          ['2', '3'],
        ]) {
          const input = await files.read(name)
          await addRound(
            plan,
            { plan: 'Adjust sum', edits: [{ path: name, find, replace }], commands: [] },
            [input],
            [name],
            async () => true,
          )
          const { change } = authorizeAction(plan, [name], {
            action: 'auto',
            digest: plan.changes.at(-1)!.digest,
          })
          await writeChange(files, plan, versions, change!, false, true)
          advance(plan)
        }
        expect((await files.read(name)).text).toBe('export const sum = 3 + 1')
        for (const entry of [...plan.changes].reverse()) {
          const { change } = authorizeAction(plan, [name], { action: 'undo', digest: entry.digest })
          await writeChange(files, plan, versions, change!, true, false)
        }
        expect((await files.read(name)).text).toBe(original.text)
        const ch = await call<ClientChannel>((cb) => client.shell(cb))
        const ch2 = await call<ClientChannel>((cb) => client.shell(cb))
        ch.setWindow(24, 80, 0, 0)
        let output = ''
        ch.on('data', (b: Buffer) => (output += b.toString()))
        ch.write('printf "shell-%s" 123; exit\r')
        await once(ch, 'close')
        expect(output).toContain('shell-123')
        ch2.close()
        app.listen(0, '127.0.0.1')
        await once(app, 'listening')
        const forward = await call<ClientChannel>((cb) =>
          client.forwardOut('127.0.0.1', 0, '127.0.0.1', (app.address() as AddressInfo).port, cb),
        )
        forward.write('GET / HTTP/1.0\r\nHost: localhost\r\n\r\n')
        const [data] = await once(forward, 'data')
        expect(data.toString()).toContain('preview')
      } finally {
        client.end()
      }
    } finally {
      app.close()
      proc.kill()
      await rm(root, { recursive: true, force: true })
    }
  },
  20000,
)
