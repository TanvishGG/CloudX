import { useEffect, useState, type FormEvent } from 'react'
import type { Preset, Credential, VaultState, Workspace } from '@/shared/contracts'
import { ProviderFields } from '@/features/providers/ProviderFields'
import { api, message } from '@/lib/api'
import type { Profile } from '@/shared/contracts'
import { HostKey, type Trust } from '@/features/connections/HostKey'

type Recent = Pick<Workspace, 'host' | 'username' | 'root'> & { port: number }
export function Connect({
  kind,
  id,
  vault,
  refresh,
  connected,
  configured,
  showVault,
}: {
  kind: 'ssh' | 'ai'
  id?: string
  vault: VaultState
  refresh: () => Promise<void>
  connected: (w: Workspace) => void
  configured: (p: Profile) => void
  showVault: () => void
}) {
  const [recent, setRecent] = useState<Recent[]>([]),
    [index, setIndex] = useState('')
  const [key, setKey] = useState(false),
    [save, setSave] = useState(false)
  const [trust, setTrust] = useState<Trust>(),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const isSSH = kind === 'ssh'
  const current = recent[Number(index || -1)]
  const records = vault.saved.filter((x) => x.kind === kind)
  useEffect(() => {
    if (isSSH)
      api<Recent[]>('remote/recent')
        .then(setRecent)
        .catch((e) => setError(message(e)))
  }, [isSSH])
  async function go(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const get = (name: string) => String(data.get(name) || '')
    const value: Credential = isSSH
      ? {
          kind: 'ssh',
          host: get('host'),
          username: get('username'),
          port: Number(get('port')),
          ...(key
            ? { privateKey: get('key'), passphrase: get('passphrase') || undefined }
            : { password: get('password') }),
        }
      : {
          kind: 'ai',
          provider: get('provider') as Preset,
          base: get('base'),
          key: get('token'),
          workspaceId: get('workspaceId') || undefined,
          model: get('model'),
          route: get('route') === 'ssh' ? 'ssh' : 'direct',
        }
    setBusy(true)
    setError('')
    try {
      const saveProfile = async (root?: string) => {
        if (!save || !vault.unlocked) return
        const label = get('label').trim()
        if (
          records.some((x) => x.label === label) &&
          !confirm('Replace the saved credential named ' + label + '?')
        )
          return
        await api('vault', {
          action: 'save',
          label,
          value: value.kind === 'ssh' ? { ...value, root } : value,
        })
        await refresh()
      }
      if (isSSH) {
        const result = await api<Workspace | Trust>('remote/connect', {
          value,
          root: get('root'),
          trust: trust?.fingerprint,
        })
        if ('fingerprint' in result) {
          setTrust(result)
          return
        }
        try {
          await saveProfile(result.root)
        } catch (e) {
          alert('Connected, but the credential was not saved. ' + message(e))
        }
        connected(result)
      } else {
        const p = await api<Profile>('agent/' + id, { value, action: 'configure' })
        await saveProfile()
        configured(p)
      }
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={go} autoComplete="off" onChange={() => setTrust(undefined)}>
      {isSSH && !!recent.length && (
        <div className="recent">
          <span>Recent folders</span>
          {recent.map((w, i) => (
            <button
              type="button"
              key={i}
              aria-pressed={index === String(i)}
              onClick={() => {
                setTrust(undefined)
                setIndex(index === String(i) ? '' : String(i))
              }}
            >
              {w.username}@{w.host}:{w.port} · {w.root}
            </button>
          ))}
        </div>
      )}
      {isSSH ? (
        <section key={index}>
          <div className="line">
            <label>
              Host
              <input
                required
                name="host"
                placeholder="Server hostname or IP"
                defaultValue={current?.host}
              />
            </label>
            <label style={{ maxWidth: 84 }}>
              Port
              <input
                type="number"
                name="port"
                min={1}
                max={65535}
                required
                defaultValue={current?.port ?? 22}
              />
            </label>
          </div>
          <label>
            Username
            <input required name="username" defaultValue={current?.username} />
          </label>
          <label>
            Authentication
            <select
              value={key ? 'key' : 'password'}
              onChange={(e) => setKey(e.target.value === 'key')}
            >
              <option value="password">Password</option>
              <option value="key">Private key</option>
            </select>
          </label>
          {key ? (
            <>
              <label>
                Private key
                <textarea name="key" rows={4} required spellCheck={false} />
              </label>
              <label>
                Passphrase (optional)
                <input name="passphrase" type="password" />
              </label>
            </>
          ) : (
            <label>
              SSH password
              <input required type="password" name="password" />
            </label>
          )}
        </section>
      ) : (
        <ProviderFields />
      )}
      {isSSH && (
        <label key={'root' + index}>
          Remote folder
          <input name="root" placeholder="Home directory" defaultValue={current?.root} />
        </label>
      )}
      {vault.unlocked ? (
        <>
          <label className="check">
            <input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} />
            Save credentials to encrypted vault
          </label>
          {save && (
            <label>
              Credential name
              <input required name="label" maxLength={64} />
            </label>
          )}
        </>
      ) : (
        <p>
          Session only.{' '}
          <button className="link" type="button" onClick={showVault}>
            {vault.created ? 'Unlock' : 'Create'} vault
          </button>{' '}
          to save credentials.
        </p>
      )}
      {trust && <HostKey trust={trust} />}
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      <button className="primary" disabled={busy}>
        {busy
          ? isSSH
            ? 'Connecting…'
            : 'Selecting…'
          : trust
            ? 'Trust fingerprint and connect'
            : isSSH
              ? 'Connect to server'
              : 'Use model'}
      </button>
    </form>
  )
}
