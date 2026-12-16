import { randomBytes } from 'node:crypto'
import { test, expect } from 'vitest'
import { describeRecord, seal } from '../apps/api/vault'
const vault = { owner: 'owner', id: 'vault', key: randomBytes(32) }
const record = (kind: string, fields: object) => ({
  id: 'record',
  label: 'Development',
  kind,
  data: seal(
    vault.key,
    Buffer.from(JSON.stringify({ kind, ...fields })),
    vault.owner,
    vault.id,
    'record',
    kind,
  ),
})
test('only SSH connection details are returned for new and legacy records', () => {
  const ssh = { host: 'dev.example.org', username: 'builder', port: 2222 }
  for (const auth of [
    { password: 'password' },
    { privateKey: 'key', passphrase: 'passphrase', root: '/project' },
  ]) {
    expect(describeRecord(vault, record('ssh', { ...ssh, ...auth }))).toEqual({
      id: 'record',
      label: 'Development',
      kind: 'ssh',
      ...ssh,
      root: auth.root ?? '',
    })
  }
})
test('saved model summaries exclude keys, workspace IDs and private URL components', () => {
  const ai = record('ai', {
    key: 'private',
    model: 'model-id',
    route: 'direct',
    workspaceId: 'private_id',
    base: 'https://user:pass@ai.example.org:8443/tenant?token=secret',
  })
  expect(describeRecord(vault, ai)).toEqual({
    id: 'record',
    label: 'Development',
    kind: 'ai',
    provider: 'custom',
    model: 'model-id',
    route: 'direct',
    endpoint: 'ai.example.org:8443',
  })
  expect(describeRecord({ ...vault, owner: 'other' }, ai)).toEqual({
    id: 'record',
    label: 'Development',
    kind: 'unavailable',
  })
})
