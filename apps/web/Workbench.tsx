import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Files,
  GitBranch,
  MonitorCog,
  KeyRound,
  Settings,
  Terminal,
  Columns2,
  X,
  Plus,
  Bot,
  Globe,
  Save,
  Unplug,
  UserRound,
  FolderOpen,
  Server,
} from 'lucide-react'
import type { Account, Workspace, Document, Change } from '@cloudx/protocol'
import { api, googleLogin, message } from './api'
import { Connect, Vault, Dialog, type Profile } from './Settings'
import { Editor, Diff, createModel, diagnostics, type Model } from './Editor'
import { Assistant } from './Assistant'
import { Explorer } from './Explorer'
import { Shell } from './Shell'
import { ConnectionHome, SavedConnections, useConnections, useVault } from './Connections'
import './ide.css'

type Props = { user: Account; google: boolean; light: boolean; toggle: () => void }
type Modal =
  | 'Account'
  | 'Connect via SSH'
  | 'Credential vault'
  | 'AI provider'
  | 'Editor settings'
  | 'Forward port'
  | 'Remote capabilities'
  | 'Git'
type Tab = Document & { model: Model; changed?: boolean }
type Tunnel = { host: string; port: number }
function Icon({
  title,
  action,
  children,
}: {
  title: string
  action: () => void
  children: ReactNode
}) {
  return (
    <button aria-label={title} title={title} className="icon" onClick={action}>
      {children}
    </button>
  )
}
export default function Workbench(props: Props) {
  const vaultAccess = useVault()
  const [workspaces, setWorkspaces] = useState<(Workspace & { initialModel?: string })[]>([]),
    [active, setActive] = useState('')
  return (
    <>
      {[...workspaces, ...(workspaces.length ? [] : [undefined])].map((w) => (
        <div key={w?.id ?? 'home'} hidden={!!w && active !== w.id}>
          <WorkspaceView
            {...props}
            w={w}
            vaultAccess={vaultAccess}
            workspaces={workspaces}
            select={setActive}
            connected={(item, initialModel) => {
              setWorkspaces((prev) => [...prev, { ...item, initialModel }])
              setActive(item.id)
            }}
            disconnected={() => {
              const rest = workspaces.filter((other) => other !== w)
              setWorkspaces(rest)
              setActive(rest[0]?.id ?? '')
            }}
          />
        </div>
      ))}
    </>
  )
}
function WorkspaceView({
  user,
  google,
  light,
  toggle,
  w,
  workspaces,
  select,
  connected,
  disconnected,
  vaultAccess,
}: Props & {
  vaultAccess: ReturnType<typeof useVault>
  w?: Workspace & { initialModel?: string }
  workspaces: Workspace[]
  select: (id: string) => void
  connected: (w: Workspace, model?: string) => void
  disconnected: () => void
}) {
  const [modal, setModal] = useState<Modal>(),
    [profile, setProfile] = useState<Profile>()
  const [files, setFiles] = useState<Tab[]>([]),
    [path, setPath] = useState(''),
    [other, setOther] = useState('')
  const [left, setLeft] = useState(true),
    [right, setRight] = useState(true),
    [terminal, setTerminal] = useState(false),
    [started, setStarted] = useState(false)
  const [generation, setGeneration] = useState(0),
    [error, setError] = useState(''),
    [git, setGit] = useState('')
  const [change, review] = useState<Change>(),
    [unified, setUnified] = useState(false),
    [problems, setProblems] = useState<string[]>([])
  const [font, setFont] = useState(14),
    [minimap, setMinimap] = useState(true),
    [autosave, setAutosave] = useState(false)
  const [tunnels, setTunnels] = useState<Tunnel[]>([])
  const [revision, update] = useState(0)
  const current = files.find((f) => f.path === path),
    second = files.find((f) => f.path === other)
  const fileUrl = 'remote/' + w?.id + '/files'
  const models = useRef(new Set<Model>()),
    saving = useRef(new Set<Model>())
  const dirty = (tab: Tab) => tab.model.getValue() !== tab.text
  const dirtyPath = (p: string) => files.some((f) => f.path === p && dirty(f))
  const refresh = () => setGeneration((g) => g + 1)
  const { state: vault, refresh: refreshVault } = vaultAccess
  const { actions, finish, verification } = useConnections({
    vault,
    workspace: w,
    initialModel: w?.initialModel,
    refresh: refreshVault,
    connected: (item, model) => {
      setModal(undefined)
      connected(item, model)
    },
    configured: (profile) => {
      setProfile(profile)
      setModal(undefined)
      setRight(true)
    },
  })
  const status = vaultAccess.error ? (
    <div role="alert" className="error">
      {vaultAccess.error} <button onClick={vaultAccess.load}>Retry</button>
    </div>
  ) : (
    <p role="status">Loading vault…</p>
  )
  const saved = (kind?: 'ssh' | 'ai') =>
    vault?.unlocked && <SavedConnections saved={vault.saved} actions={actions} kind={kind} />
  const attempt = async (fn: () => Promise<void>) => {
    setError('')
    try {
      await fn()
    } catch (e) {
      setError(message(e))
    }
  }
  const home = () => setModal('Connect via SSH')
  function showShell() {
    if (!w) return home()
    setStarted(true)
    setTerminal(!terminal)
  }
  useEffect(() => {
    if (!w) return
    const sub = diagnostics(w.id, setProblems)
    const all = models.current
    return () => {
      sub.dispose()
      for (const model of all) model.dispose()
    }
  }, [w])
  useEffect(() => {
    const guard = (e: BeforeUnloadEvent) => {
      if (files.some(dirty)) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [files])
  useEffect(() => {
    if (!current || current.changed) return
    const timer = setInterval(async () => {
      if (saving.current.has(current.model) || document.hidden) return
      try {
        const doc = await api<Document>(fileUrl, { action: 'read', path: current.path })
        if (doc.version !== current.version)
          setFiles((all) => all.map((f) => (f === current ? { ...f, changed: true } : f)))
      } catch (e) {
        setError(message(e))
      }
    }, 15000)
    return () => clearInterval(timer)
  }, [current, fileUrl])
  useEffect(() => {
    if (!autosave) return
    const t = setTimeout(() => {
      for (const tab of files) if (dirty(tab) && !tab.changed) void save(tab)
    }, 1400)
    return () => clearTimeout(t)
  }, [autosave, revision, files])
  async function save(tab: Tab) {
    if (!dirty(tab) || saving.current.has(tab.model)) return
    await attempt(async () => {
      saving.current.add(tab.model)
      try {
        const doc = await api<Document>(fileUrl, {
          action: 'save',
          path: tab.path,
          text: tab.model.getValue(),
          version: tab.version,
        })
        setFiles((prev) =>
          prev.map((f) => (f.model === tab.model ? { ...f, ...doc, changed: false } : f)),
        )
      } finally {
        saving.current.delete(tab.model)
      }
    })
  }
  function close(tab: Tab) {
    if (dirty(tab) && !confirm('Discard unsaved changes to ' + tab.path + '?')) return
    setFiles((prev) => prev.filter((f) => f !== tab))
    if (tab === current) setPath(files.find((f) => f !== tab)?.path ?? '')
    if (tab === second) setOther('')
    models.current.delete(tab.model)
    tab.model.dispose()
  }
  async function open(p: string, reload = false) {
    if (!w) return
    const existing = files.find((f) => f.path === p)
    if (!reload) {
      setPath(p)
      review(undefined)
    }
    if (existing && !reload) return
    const doc = await api<Document>(fileUrl, { action: 'read', path: p })
    const model = createModel(w.id, p, doc.text)
    if (existing) {
      if (dirty(existing) && !confirm('Replace your unsaved changes with the remote file?')) return
      model.setValue(doc.text)
    } else if (!models.current.has(model)) {
      model.onDidChangeContent(() => update((v) => v + 1))
      models.current.add(model)
    }
    setFiles((prev) => [...prev.filter((f) => f.path !== p), { ...doc, model }])
  }
  async function reload(p: string, deleted: boolean) {
    refresh()
    const tab = files.find((f) => f.path === p)
    if (deleted) {
      if (tab) close(tab)
      return
    }
    if (tab) await open(p, true)
  }
  async function gitRead(operation: string) {
    setGit(
      (await api<{ output: string }>(fileUrl, { action: 'git', operation })).output ||
        'No changes.',
    )
  }
  function disconnect() {
    if (
      files.some(dirty) &&
      !confirm(
        'Close this SSH workspace and its terminals? Unsaved edits and review history will be lost.',
      )
    )
      return
    void attempt(async () => {
      try {
        await api(fileUrl, { action: 'disconnect' })
      } finally {
        disconnected()
      }
    })
  }
  const settings = { font, minimap, light }
  return (
    <main className="ide">
      <div className="top">
        <img alt="CloudX" src="/mark.svg" />
        <Icon title="Connect to a server" action={home}>
          <Plus />
        </Icon>
        {w ? (
          <select aria-label="Workspace" value={w.id} onChange={(e) => select(e.target.value)}>
            {workspaces.map((item) => (
              <option key={item.id} value={item.id}>
                {item.username}@{item.host} · {item.root}
              </option>
            ))}
          </select>
        ) : (
          <span>CloudX</span>
        )}
        <div className="spacer" />
        {w && (
          <>
            <Icon title="Forward port" action={() => setModal('Forward port')}>
              <Globe />
            </Icon>
            <Icon title="Toggle terminal" action={showShell}>
              <Terminal />
            </Icon>
            <Icon title="Toggle agent" action={() => setRight(!right)}>
              <Bot />
            </Icon>
            <Icon title="Disconnect" action={disconnect}>
              <Unplug />
            </Icon>
          </>
        )}
        <Icon title="Account" action={() => setModal('Account')}>
          <UserRound />
        </Icon>
      </div>
      <div className="panels">
        <nav>
          {w && (
            <>
              <Icon title="Explorer" action={() => setLeft(!left)}>
                <Files />
              </Icon>
              <Icon
                title="Git"
                action={() => {
                  setModal('Git')
                  void attempt(() => gitRead('status'))
                }}
              >
                <GitBranch />
              </Icon>
              <Icon title="Remote capabilities" action={() => setModal('Remote capabilities')}>
                <MonitorCog />
              </Icon>
            </>
          )}
          <div className="spacer" />
          <Icon title="Credential vault" action={() => setModal('Credential vault')}>
            <KeyRound />
          </Icon>
          <Icon title="Editor settings" action={() => setModal('Editor settings')}>
            <Settings />
          </Icon>
        </nav>
        {!w ? (
          <ConnectionHome
            vault={vault}
            actions={actions}
            status={status}
            home={home}
            refreshVault={refreshVault}
            manage={() => setModal('Credential vault')}
          />
        ) : (
          <>
            {left && (
              <aside className="explorer">
                <header title={w.root}>{w.root}</header>
                <Explorer
                  key={generation}
                  url={fileUrl}
                  open={(p) => attempt(() => open(p))}
                  report={setError}
                  refresh={refresh}
                  protect={(p) => files.some((f) => f.path === p || f.path.startsWith(p + '/'))}
                />
              </aside>
            )}
            <section className="middle">
              <div className="tabs">
                {files.map((tab) => (
                  <div key={tab.path} className={tab === current ? 'active' : ''}>
                    <button
                      title={tab.path}
                      onClick={() => {
                        review(undefined)
                        setPath(tab.path)
                      }}
                    >
                      {dirty(tab) ? '● ' : ''}
                      {tab.path.split('/').at(-1)}
                    </button>
                    <Icon title="Close tab" action={() => close(tab)}>
                      <X />
                    </Icon>
                  </div>
                ))}
              </div>
              {change ? (
                <>
                  <div className="line">
                    <span>Review · {change.path}</span>
                    <button onClick={() => setUnified(!unified)}>
                      {unified ? 'Side by side' : 'Unified'}
                    </button>
                    <Icon title="Close diff" action={() => review(undefined)}>
                      <X />
                    </Icon>
                  </div>
                  <Diff change={change} unified={unified} />
                </>
              ) : current ? (
                <>
                  <div className="line crumbs">
                    <span>{current.path.split('/').join('  ›  ')}</span>
                    {current.changed && (
                      <button className="danger" onClick={() => attempt(() => open(path, true))}>
                        File changed · Reload
                      </button>
                    )}
                    <Icon title="Save file" action={() => save(current)}>
                      <Save />
                    </Icon>
                    <Icon title="Toggle split editor" action={() => setOther(other ? '' : path)}>
                      <Columns2 />
                    </Icon>
                  </div>
                  <div className="editors">
                    <Editor {...settings} model={current.model} onSave={() => save(current)} />
                    {second && (
                      <Editor {...settings} model={second.model} onSave={() => save(second)} />
                    )}
                  </div>
                </>
              ) : (
                <div className="empty">
                  <FolderOpen />
                  <h2>Open a file from the explorer</h2>
                  <button className="border" onClick={showShell}>
                    <Terminal />
                    Toggle terminal
                  </button>
                </div>
              )}
              {started && (
                <div hidden={!terminal} className="bottom">
                  <Shell id={w.id} problems={problems} />
                </div>
              )}
            </section>
            <aside className="right" hidden={!right}>
              <Assistant
                id={w.id}
                paths={files.map((f) => f.path)}
                dirty={dirtyPath}
                profile={profile}
                models={saved('ai')}
                configure={() => setModal('AI provider')}
                review={review}
                reload={reload}
              />
            </aside>
          </>
        )}
      </div>
      <footer>
        {w ? (
          <>
            <Server />
            {w.username}@{w.host}
            <span className="spacer" />
            {current && <>{current.model.getLanguageId()} · UTF-8</>}
          </>
        ) : (
          'No server connected'
        )}
      </footer>
      {error && !modal && (
        <div className="toast">
          {error}
          <Icon title="Dismiss" action={() => setError('')}>
            <X />
          </Icon>
        </div>
      )}
      {verification}
      {modal && (
        <Dialog title={modal} close={() => setModal(undefined)}>
          {error && <p className="error">{error}</p>}
          {modal === 'Account' && (
            <>
              <h3>{user.name}</h3>
              <p>{user.email}</p>
              <div className="line">
                <a href="/docs" target="_blank" rel="noreferrer">
                  Docs
                </a>
                <a href="/privacy" target="_blank" rel="noreferrer">
                  Privacy
                </a>
                <a href="/terms" target="_blank" rel="noreferrer">
                  Terms
                </a>
              </div>
              {user.linked ? (
                <p>Google account linked</p>
              ) : (
                google && (
                  <button className="border" onClick={() => attempt(googleLogin)}>
                    Link Google account
                  </button>
                )
              )}
              <button
                className="danger"
                onClick={() => {
                  if (!files.some(dirty) || confirm('Sign out and discard unsaved edits?'))
                    void attempt(async () => {
                      await api('auth/logout', {})
                      location.replace('/')
                    })
                }}
              >
                Sign out
              </button>
            </>
          )}
          {['Credential vault', 'Connect via SSH', 'AI provider'].includes(modal) &&
            !vault &&
            status}
          {modal === 'Credential vault' && vault && (
            <Vault
              state={vault}
              refresh={refreshVault}
              list={(remove) => (
                <SavedConnections saved={vault.saved} actions={actions} remove={remove} />
              )}
            />
          )}
          {(modal === 'Connect via SSH' || modal === 'AI provider') && vault && (
            <>
              {saved(modal === 'AI provider' ? 'ai' : 'ssh')}
              {vault.created && !vault.unlocked && (
                <Vault inline state={vault} refresh={refreshVault} />
              )}
              <h3>{modal === 'AI provider' ? 'New provider' : 'New SSH connection'}</h3>
              <Connect
                kind={modal === 'AI provider' ? 'ai' : 'ssh'}
                id={w?.id}
                vault={vault}
                refresh={refreshVault}
                connected={finish}
                configured={(p) => {
                  setProfile(p)
                  setModal(undefined)
                }}
                showVault={() => setModal('Credential vault')}
              />
            </>
          )}
          {modal === 'Editor settings' && (
            <>
              <button className="border" onClick={toggle}>
                Use {light ? 'dark' : 'light'} theme
              </button>
              <label>
                Font size · {font}px
                <input
                  type="range"
                  min={11}
                  max={24}
                  value={font}
                  onChange={(e) => setFont(Number(e.target.value))}
                />
              </label>
              <label className="check">
                <input type="checkbox" checked={minimap} onChange={() => setMinimap(!minimap)} />
                Show minimap
              </label>
              <label className="check">
                <input type="checkbox" checked={autosave} onChange={() => setAutosave(!autosave)} />
                Autosave after typing
              </label>
            </>
          )}
          {modal === 'Remote capabilities' && <pre>{w?.capabilities}</pre>}
          {modal === 'Git' && (
            <>
              <div className="actions">
                {['status', 'diff', 'staged', 'branches', 'log'].map((op) => (
                  <button key={op} onClick={() => attempt(() => gitRead(op))}>
                    {op}
                  </button>
                ))}
              </div>
              <pre>{git}</pre>
            </>
          )}
          {modal === 'Forward port' && (
            <>
              <p>
                Open an HTTP service on the remote machine’s 127.0.0.1 in an isolated preview tab.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  const port = Number(new FormData(e.currentTarget).get('port'))
                  const win = window.open('about:blank', '_blank')
                  if (win) win.opener = null
                  void attempt(async () => {
                    try {
                      if (!win) throw Error('Allow pop-ups to open previews.')
                      const t = await api<{ host: string; url: string }>('preview/' + w?.id, {
                        port,
                      })
                      setTunnels((prev) => [...prev, { host: t.host, port }])
                      win.location.replace(t.url)
                    } catch (e) {
                      win?.close()
                      throw e
                    }
                  })
                }}
              >
                <label>
                  Remote port
                  <input required type="number" min={1} max={65535} name="port" />
                </label>
                <button className="primary">Open preview</button>
              </form>
              {tunnels.map((t) => (
                <div className="line" key={t.host}>
                  <a href={'https://' + t.host} target="_blank" rel="noreferrer">
                    Port {t.port}
                  </a>
                  <button
                    onClick={() =>
                      attempt(async () => {
                        await api('preview/' + w?.id, { stop: t.host })
                        setTunnels(tunnels.filter((x) => x !== t))
                      })
                    }
                  >
                    Stop
                  </button>
                </div>
              ))}
            </>
          )}
        </Dialog>
      )}
    </main>
  )
}
