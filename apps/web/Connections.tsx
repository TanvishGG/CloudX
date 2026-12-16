import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  KeyRound,
  Plus,
  ArrowUpRight,
  Check,
  FolderOpen,
  Server,
  Trash2,
  TriangleAlert,
} from 'lucide-react'
import { presets, type Saved, type VaultState, type Workspace } from '@cloudx/protocol'
import { api, message } from './api'
import { ProviderIcon } from './ProviderFields'
import { Vault, Dialog, HostKey, type Profile, type Trust } from './Settings'

type ServerRecord = Extract<Saved, { kind: 'ssh' }>
type ModelRecord = Extract<Saved, { kind: 'ai' }>

export function useVault() {
  const [state, setState] = useState<VaultState>()
  const [error, setError] = useState('')
  const channel = useRef<BroadcastChannel | null>(null)
  const sequence = useRef(0)
  const load = useCallback(async () => {
    const version = ++sequence.current
    try {
      const next = await api<VaultState>('vault')
      if (version === sequence.current) {
        setState(next)
        setError('')
      }
    } catch (e) {
      if (version === sequence.current) {
        setState(undefined)
        setError(message(e))
      }
    }
  }, [])
  useEffect(() => {
    void load()
    window.addEventListener('focus', load)
    if ('BroadcastChannel' in window) {
      channel.current = new BroadcastChannel('cloudx-vault')
      channel.current.onmessage = load
    }
    return () => {
      window.removeEventListener('focus', load)
      channel.current?.close()
      channel.current = null
    }
  }, [load])
  const refresh = useCallback(() => {
    channel.current?.postMessage('refresh')
    return load()
  }, [load])
  return { state, refresh, error, load }
}

type Challenge = { server: ServerRecord; root: string; trust: Trust }
export function useConnections({
  vault,
  workspace,
  initialModel,
  connected,
  configured,
  refresh,
}: {
  vault?: VaultState
  workspace?: Workspace
  initialModel?: string
  connected: (w: Workspace, model?: string) => void
  configured: (profile: Profile) => void
  refresh: () => Promise<void>
}) {
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState('')
  const [challenge, setChallenge] = useState<Challenge>()
  const started = useRef(false)
  useEffect(() => {
    if (!vault?.saved.some((s) => s.id === pending)) setPending('')
    if (!vault?.saved.some((s) => s.id === challenge?.server.id)) setChallenge(undefined)
    if (!vault?.unlocked) setError('')
  }, [vault])
  async function run(id: string, fn: () => Promise<void>) {
    if (busy) return
    setBusy(id)
    setError('')
    try {
      await fn()
    } catch (e) {
      setChallenge(undefined)
      await refresh()
      setError(message(e))
    } finally {
      setBusy('')
    }
  }
  function configure(id: string) {
    if (!workspace) {
      setPending(pending === id ? '' : id)
      return
    }
    void run(id, async () => {
      configured(await api<Profile>('agent/' + workspace.id, { action: 'configure', saved: id }))
    })
  }
  useEffect(() => {
    if (initialModel && !started.current) {
      started.current = true
      configure(initialModel)
    }
  }, [initialModel])
  function finish(item: Workspace) {
    connected(item, pending || undefined)
  }
  function connect(server: ServerRecord, root: string, trust?: Trust) {
    void run(server.id, async () => {
      const result = await api<Workspace | Trust>('remote/connect', {
        saved: server.id,
        root,
        trust: trust?.fingerprint,
      })
      if ('fingerprint' in result) {
        setChallenge({ server, root, trust: result })
        return
      }
      setChallenge(undefined)
      finish(result)
    })
  }
  const verification = challenge && (
    <Dialog
      title={challenge.server.username + '@' + challenge.server.host + ':' + challenge.server.port}
      close={() => setChallenge(undefined)}
    >
      <HostKey trust={challenge.trust} />
      <button
        className="primary"
        disabled={!!busy}
        onClick={() => connect(challenge.server, challenge.root, challenge.trust)}
      >
        {busy ? 'Connecting…' : 'Trust fingerprint and connect'}
      </button>
    </Dialog>
  )
  return {
    finish,
    verification,
    actions: { connect, configure, busy, error, pending, attached: !!workspace },
  }
}

type Actions = ReturnType<typeof useConnections>['actions']
function ServerRow({ item, actions }: { item: ServerRecord; actions: Actions }) {
  const [editing, edit] = useState(false)
  const [folder, setFolder] = useState(item.root)
  const root = editing ? folder : item.root
  return (
    <div className="server-row">
      <button
        type="button"
        className="connection"
        disabled={!!actions.busy}
        onClick={() => actions.connect(item, root)}
      >
        <span className="connection-symbol">
          <Server />
        </span>
        <span className="record">
          <strong>{item.label}</strong>
          <span>
            {item.username}@{item.host}:{item.port} · {root || 'Home directory'}
          </span>
        </span>
        <span className="row-action">
          {actions.busy === item.id ? (
            'Connecting…'
          ) : (
            <>
              Connect <ArrowUpRight />
            </>
          )}
        </span>
      </button>
      <button
        className="icon"
        type="button"
        title="Open a different folder"
        aria-label={'Change folder for ' + item.label}
        aria-expanded={editing}
        disabled={!!actions.busy}
        onClick={() => edit(!editing)}
      >
        <FolderOpen />
      </button>
      {editing && (
        <input
          autoFocus
          aria-label={'Remote folder for ' + item.label}
          placeholder="Home directory"
          value={folder}
          maxLength={2048}
          disabled={!!actions.busy}
          onChange={(e) => setFolder(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') actions.connect(item, root)
          }}
        />
      )}
    </div>
  )
}
function ModelRow({ item, actions }: { item: ModelRecord; actions: Actions }) {
  const chosen = actions.pending === item.id
  return (
    <button
      type="button"
      className="connection"
      aria-pressed={actions.attached ? undefined : chosen}
      disabled={!!actions.busy}
      onClick={() => actions.configure(item.id)}
    >
      <span className="connection-symbol">
        <ProviderIcon id={item.provider} />
      </span>
      <span className="record">
        <strong>{item.label}</strong>
        <span>
          {item.provider === 'custom' ? item.endpoint : presets[item.provider].name} · {item.model}
          {item.route === 'ssh' ? ' · via SSH' : ''}
        </span>
      </span>
      <span className="row-action">
        {actions.busy === item.id ? (
          'Testing…'
        ) : chosen ? (
          <>
            <Check />
            Selected
          </>
        ) : actions.attached ? (
          'Use model'
        ) : (
          'Use next'
        )}
      </span>
    </button>
  )
}

export function SavedConnections({
  saved,
  actions,
  kind,
  remove,
}: {
  saved: Saved[]
  actions: Actions
  kind?: 'ssh' | 'ai'
  remove?: (item: Saved) => void
}) {
  return (
    <div className="saved-list">
      {(['ssh', 'ai', 'unavailable'] as const).map((type) => {
        const records = saved.filter((s) => s.kind === type)
        if ((kind && type !== kind) || !records.length) return null
        return (
          <div key={type} className="saved-group">
            <h3>
              {type === 'ssh'
                ? 'SSH servers'
                : type === 'ai'
                  ? 'AI providers'
                  : 'Unavailable credentials'}
            </h3>
            {records.map((item) => (
              <div className="saved-row" key={item.id}>
                {item.kind === 'ssh' ? (
                  <ServerRow actions={actions} item={item} />
                ) : item.kind === 'ai' ? (
                  <ModelRow item={item} actions={actions} />
                ) : (
                  <span>
                    <TriangleAlert /> {item.label} could not be opened.
                  </span>
                )}
                {remove && (
                  <button
                    type="button"
                    disabled={!!actions.busy}
                    className="icon"
                    title="Delete"
                    aria-label={'Delete ' + item.label}
                    onClick={() => remove(item)}
                  >
                    <Trash2 />
                  </button>
                )}
              </div>
            ))}
            {type === 'ai' && (
              <p>
                {actions.attached
                  ? 'Using a model sends a short test prompt.'
                  : 'Select a model to test when you connect to your next server.'}{' '}
                Your provider may charge for the test.
              </p>
            )}
          </div>
        )
      })}
      {actions.error && (
        <p className="error" role="alert">
          {actions.error}
        </p>
      )}
    </div>
  )
}

export function ConnectionHome({
  vault,
  status,
  actions,
  manage,
  home,
  refreshVault,
}: {
  vault?: VaultState
  status: ReactNode
  actions: Actions
  manage: () => void
  home: () => void
  refreshVault: () => Promise<void>
}) {
  return (
    <div className="connection-home">
      <div>
        <div className="connection-heading">
          <h1>Connections</h1>
          <button className="border" onClick={manage}>
            <KeyRound />
            {vault?.unlocked ? 'Manage vault' : 'Credential vault'}
          </button>
          <button className="primary" onClick={home}>
            <Plus />
            Connect via SSH
          </button>
        </div>
        {!vault ? (
          status
        ) : vault.unlocked ? (
          vault.saved.length ? (
            <SavedConnections saved={vault.saved} actions={actions} />
          ) : (
            <p>
              Vault unlocked. Connect via SSH and choose “Save credentials” to add your first
              server.
            </p>
          )
        ) : (
          <Vault inline state={vault} refresh={refreshVault} />
        )}
      </div>
    </div>
  )
}
