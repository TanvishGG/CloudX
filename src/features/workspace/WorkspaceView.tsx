import { useState } from 'react'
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
import type { Account, Workspace, Profile } from '@/shared/contracts'
import { api } from '@/lib/api'
import { Editor, Diff } from '@/features/editor/Editor'
import { Assistant } from '@/features/agent/Assistant'
import { Explorer } from '@/features/editor/Explorer'
import { Shell } from '@/features/terminal/Shell'
import { Dialog } from '@/components/Dialog'
import { Vault } from '@/features/vault/Vault'
import { Connect } from '@/features/connections/Connect'
import { useVault } from '@/features/vault/useVault'
import { useConnections } from '@/features/connections/useConnections'
import { SavedConnections } from '@/features/connections/SavedConnections'
import { ConnectionHome } from '@/features/connections/ConnectionHome'
import { IconButton } from '@/components/IconButton'
import { useOperation } from './useOperation'
import { AccountPanel } from '@/features/auth/AccountPanel'
import { PortForwarding, type Tunnel } from './PortForwarding'
import { useEditorTabs } from '@/features/editor/useEditorTabs'

export type WorkspaceProps = { user: Account; google: boolean; light: boolean; toggle: () => void }
type Modal =
  | 'Account'
  | 'Connect via SSH'
  | 'Credential vault'
  | 'AI provider'
  | 'Editor settings'
  | 'Forward port'
  | 'Remote capabilities'
  | 'Git'
export function WorkspaceView({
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
}: WorkspaceProps & {
  vaultAccess: ReturnType<typeof useVault>
  w?: Workspace & { initialModel?: string }
  workspaces: Workspace[]
  select: (id: string) => void
  connected: (w: Workspace, model?: string) => void
  disconnected: () => void
}) {
  const [modal, setModal] = useState<Modal>(),
    [profile, setProfile] = useState<Profile>()
  const [left, setLeft] = useState(true),
    [right, setRight] = useState(true),
    [terminal, setTerminal] = useState(false),
    [started, setStarted] = useState(false)
  const [generation, setGeneration] = useState(0),
    [git, setGit] = useState('')
  const [unified, setUnified] = useState(false)
  const [font, setFont] = useState(14),
    [minimap, setMinimap] = useState(true),
    [autosave, setAutosave] = useState(false)
  const [tunnels, setTunnels] = useState<Tunnel[]>([])
  const refresh = () => setGeneration((g) => g + 1)
  const { error, setError, attempt } = useOperation()
  const {
    files,
    path,
    setPath,
    other,
    setOther,
    current,
    second,
    fileUrl,
    dirty,
    dirtyPath,
    problems,
    save,
    close,
    open,
    reload,
    change,
    review,
  } = useEditorTabs({ workspace: w, autosave, refresh, setError, attempt })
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
  const home = () => setModal('Connect via SSH')
  function showShell() {
    if (!w) return home()
    setStarted(true)
    setTerminal(!terminal)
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
        <IconButton title="Connect to a server" action={home}>
          <Plus />
        </IconButton>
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
            <IconButton title="Forward port" action={() => setModal('Forward port')}>
              <Globe />
            </IconButton>
            <IconButton title="Toggle terminal" action={showShell}>
              <Terminal />
            </IconButton>
            <IconButton title="Toggle agent" action={() => setRight(!right)}>
              <Bot />
            </IconButton>
            <IconButton title="Disconnect" action={disconnect}>
              <Unplug />
            </IconButton>
          </>
        )}
        <IconButton title="Account" action={() => setModal('Account')}>
          <UserRound />
        </IconButton>
      </div>
      <div className="panels">
        <nav>
          {w && (
            <>
              <IconButton title="Explorer" action={() => setLeft(!left)}>
                <Files />
              </IconButton>
              <IconButton
                title="Git"
                action={() => {
                  setModal('Git')
                  void attempt(() => gitRead('status'))
                }}
              >
                <GitBranch />
              </IconButton>
              <IconButton
                title="Remote capabilities"
                action={() => setModal('Remote capabilities')}
              >
                <MonitorCog />
              </IconButton>
            </>
          )}
          <div className="spacer" />
          <IconButton title="Credential vault" action={() => setModal('Credential vault')}>
            <KeyRound />
          </IconButton>
          <IconButton title="Editor settings" action={() => setModal('Editor settings')}>
            <Settings />
          </IconButton>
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
                    <IconButton title="Close tab" action={() => close(tab)}>
                      <X />
                    </IconButton>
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
                    <IconButton title="Close diff" action={() => review(undefined)}>
                      <X />
                    </IconButton>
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
                    <IconButton title="Save file" action={() => save(current)}>
                      <Save />
                    </IconButton>
                    <IconButton
                      title="Toggle split editor"
                      action={() => setOther(other ? '' : path)}
                    >
                      <Columns2 />
                    </IconButton>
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
          <IconButton title="Dismiss" action={() => setError('')}>
            <X />
          </IconButton>
        </div>
      )}
      {verification}
      {modal && (
        <Dialog title={modal} close={() => setModal(undefined)}>
          {error && <p className="error">{error}</p>}
          {modal === 'Account' && (
            <AccountPanel
              user={user}
              google={google}
              attempt={attempt}
              hasChanges={files.some(dirty)}
            />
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
          {modal === 'Forward port' && w && (
            <PortForwarding id={w.id} attempt={attempt} tunnels={tunnels} setTunnels={setTunnels} />
          )}
        </Dialog>
      )}
    </main>
  )
}
