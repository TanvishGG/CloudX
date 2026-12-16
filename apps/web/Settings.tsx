import { useEffect, useRef, useState, type ReactNode, type FormEvent } from 'react'
import { LockKeyhole, X, ShieldCheck } from 'lucide-react'
import type { Preset, Credential, VaultState, Workspace, Saved } from '@cloudx/protocol'
import { ProviderFields } from './ProviderFields'
import { api, message } from './api'

export function Dialog({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog ref={ref} onCancel={close} aria-label={title}>
      <header>
        <h2>{title}</h2>
        <button className="icon" aria-label="Close" onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  )
}
export function Vault({
  state,
  refresh,
  list,
  inline,
}: {
  state: VaultState
  refresh: () => Promise<void>
  list?: (remove: (item: Saved) => void) => ReactNode
  inline?: boolean
}) {
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  async function update(body: object) {
    setBusy(true)
    setError('')
    try {
      await api('vault', body)
      await refresh()
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    void update({
      action: state.unlocked ? 'change' : state.created ? 'unlock' : 'create',
      password: fields.get('password'),
      next: fields.get('next') || undefined,
    })
    form.reset()
  }
  const passwordForm = (
    <form onSubmit={submit}>
      <label>
        {state.unlocked ? 'Current password' : 'Vault password'}
        <input name="password" type="password" autoComplete="off" required minLength={12} />
      </label>
      {state.unlocked && (
        <label>
          New vault password
          <input type="password" autoComplete="new-password" required minLength={12} name="next" />
        </label>
      )}
      <button disabled={busy} className="primary">
        {state.unlocked ? 'Change password' : state.created ? 'Unlock vault' : 'Create vault'}
      </button>
    </form>
  )
  if (inline)
    return (
      <div className="vault-inline">
        <p>
          {state.created
            ? 'Unlock once to see your saved SSH servers and API configurations.'
            : 'Create a vault to save SSH and API credentials. Use a separate password of at least 12 characters. Forgotten vault passwords cannot be recovered.'}
        </p>
        {passwordForm}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </div>
    )
  return (
    <>
      {state.unlocked ? (
        <>
          {list?.((item) => {
            if (confirm('Delete ' + item.label + '?'))
              void update({ action: 'delete', id: item.id })
          })}
          {!state.saved.length && (
            <p>
              No saved credentials yet. Choose “Save credentials” when connecting a server or model.
            </p>
          )}
          <button disabled={busy} className="border" onClick={() => update({ action: 'lock' })}>
            <LockKeyhole />
            Lock vault
          </button>
          <details>
            <summary>Change vault password</summary>
            {passwordForm}
          </details>
        </>
      ) : (
        <>
          <p>
            Unlock once for this sign-in session. Signing out or restarting the server locks the
            vault. Use a separate password of at least 12 characters. CloudX cannot recover a
            forgotten vault password.
          </p>
          {passwordForm}
        </>
      )}
      {state.created && (
        <button
          className="danger"
          onClick={() => {
            const confirmation = prompt(
              'All saved credentials will be permanently deleted. Type DELETE VAULT to confirm.',
            )
            if (confirmation === 'DELETE VAULT') void update({ action: 'reset', confirmation })
          }}
        >
          Reset vault
        </button>
      )}
      {error && <p className="error">{error}</p>}
    </>
  )
}
export type Profile = { model: string; base: string }
type Recent = Pick<Workspace, 'host' | 'username' | 'root'> & { port: number }
export type Trust = { fingerprint: string; previous?: string }
export function HostKey({ trust }: { trust: Trust }) {
  return (
    <div className="notice">
      <b>
        <ShieldCheck /> {trust.previous ? 'Host key changed!' : 'Verify the host key'}
      </b>
      <p>Compare this fingerprint with the server administrator before trusting it.</p>
      <code>{trust.fingerprint}</code>
      {trust.previous && (
        <p>
          Previous key
          <br />
          {trust.previous}
        </p>
      )}
    </div>
  )
}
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
          ? 'Connecting…'
          : trust
            ? 'Trust fingerprint and connect'
            : isSSH
              ? 'Connect to server'
              : 'Test and use model'}
      </button>
    </form>
  )
}
