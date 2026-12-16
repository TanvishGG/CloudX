import { useState } from 'react'
import { usePageMotion } from './usePageMotion'
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  ChevronRight,
  CirclePlay,
  CodeXml,
  FileLock2,
  Fingerprint,
  KeyRound,
  LockKeyhole,
  Menu,
  Pause,
  Play,
  Server,
  ShieldCheck,
  Terminal,
  X,
} from 'lucide-react'
import { presets, providerIds, type Preset, type Account } from '@cloudx/protocol'
import { ProviderIcon } from './ProviderFields'
import { Tour, Workflow } from './Tour'
import { policies, contact, email, ArticleView } from './Policies'

const navigation = [
  ['Workspace', '/workspace'],
  ['AI providers', '/providers'],
  ['Security', '/security'],
  ['Docs', '/docs'],
]
const guides = {
  title: 'Getting started',
  summary:
    'You’ll need a public SSH server with SFTP access. A model account is optional. Your code and build tools stay on the server.',
  sections: [
    [
      'Create an account',
      [
        'Choose Get started, enter your name and email address, and enter the six-digit code from your inbox within ten minutes. If Google sign-in is enabled, you can also use a verified Google account. To link an existing email login, sign in first, then open Account.',
        'The login lasts up to 12 hours. Use Sign out before leaving a shared device.',
      ],
    ],
    [
      'Open a folder',
      [
        'Select Connect via SSH. Enter the hostname or public IP, SSH port and username. Use a password or paste your private key and its passphrase. Leave the folder empty to open your home directory or enter a remote path.',
        'Compare the SHA-256 fingerprint against a trusted record for your server before connecting. If a previously trusted key changes unexpectedly, disconnect and ask the server owner. CloudX rejects private, loopback and reserved destinations.',
      ],
    ],
    [
      'Edit and save',
      [
        'Choose a file in the explorer. Use Ctrl+S or Command+S to save, or enable autosave in Editor settings. Split the current tab and select another file to compare them. Use F1 for the editor command palette.',
        'CloudX edits UTF-8 text files up to 1 MiB. If a file changes elsewhere, copy your unsaved edits before reloading. The server needs the OpenSSH POSIX rename extension to replace an existing file atomically.',
      ],
    ],
    [
      'Terminals and previews',
      [
        'Open the terminal from the top bar. Use the plus button for another shell. Run project commands as you would in an SSH session. An interactive terminal may exit when the connection closes.',
        'If your installation has a separate preview domain, start an HTTP server bound to remote 127.0.0.1, choose Forward port, enter its port and open the preview. Stop it from the same menu. The preview does not stop the process on the server.',
      ],
    ],
    [
      'Set up a model',
      [
        'In a workspace, open the agent panel and select Add model. Choose Gemini, OpenAI or Claude, enter your provider API key and pick or type a model ID. Test and use model sends a short prompt without project files. It may incur a charge.',
        'For a compatible endpoint select Custom and enter its HTTPS API base, including the version path. For a model server on the SSH host, choose Remote loopback and use its HTTP base at 127.0.0.1.',
        'Use Files to choose up to eight saved files with at most 60,000 characters combined. Ask and Plan are read-only. Edit can propose file changes. Agent can also propose commands. Select a filename to review a patch. Only run commands you understand. Undo applies to the current run and cannot reverse command side effects.',
        'In Agent mode, keep this tab open. After each round, CloudX reads the files again and sends the model the latest contents, action results, exit codes and matching file locations. A task can make several billable requests. Choose a step limit before sending. Pause takes effect after the current step. Stop ends the task.',
        'Auto-approve is off by default. Enable it for one task to apply eligible small edits to selected source files. Review new files, larger changes and all shell commands yourself. Declining an action ends the task. Use the file name to inspect a diff, then Undo to restore edits in reverse order.',
      ],
    ],
    [
      'Use the vault',
      [
        'Session-only credentials are the default. To save credentials, create a vault from the key icon before connecting. Choose a separate password with at least 12 characters. Select Save credentials and give the record a name.',
        'After unlocking, click a saved server to connect. Use the folder icon to open a different path. Choose Use next beside a saved model before connecting or Use model in the agent panel afterwards. Both options send a short test prompt.',
        'Unlock once per login session. Manual locking and server restarts require another unlock. A vault reset permanently removes saved credentials. CloudX cannot recover the password.',
      ],
    ],
    [
      'Get help',
      [
        'Email hi@tanvish.dev with the operation, approximate time and any safe error message. Never send a password, one-time code, API key or SSH private key.',
      ],
    ],
  ] as [string, string[]][],
}
export const pageTitles: Record<string, string> = {
  '/': 'CloudX — Your server. Your IDE.',
  '/workspace': 'Remote workspace',
  '/providers': 'AI providers',
  '/security': 'Security',
  '/docs': 'Getting started',
  ...Object.fromEntries(Object.entries(policies).map(([path, a]) => [path, a.title])),
}
function Logo() {
  return (
    <a className="wordmark" href="/">
      <img src="/mark.svg" alt="" />
      CloudX
    </a>
  )
}
function Header({ path, user }: { path: string; user?: Account | null }) {
  const [menu, show] = useState(false)
  return (
    <header
      className={'site-header wrap ' + (menu ? 'expanded' : '')}
      onKeyDown={(e) => {
        if (e.key === 'Escape') show(false)
      }}
    >
      <Logo />
      <nav aria-label="Main">
        {navigation.map(([label, href]) => (
          <a aria-current={path === href ? 'page' : undefined} href={href} key={href}>
            {label}
          </a>
        ))}
      </nav>
      <div>
        {!user && <a href="/login">Sign in</a>}
        <a className="cta" href={user ? '/app' : '/signup'}>
          {user ? 'Open IDE' : 'Get started'}
          <ArrowUpRight />
        </a>
        <button
          className="menu-btn"
          aria-expanded={menu}
          aria-label="Navigation"
          onClick={() => show(!menu)}
        >
          {menu ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  )
}
function Footer() {
  return (
    <footer className="wrap site-footer">
      <div>
        <Logo />
        <a href={contact}>{email}</a>
      </div>
      <div>
        <strong>Product</strong>
        {navigation.map(([label, href]) => (
          <a href={href} key={href}>
            {label}
          </a>
        ))}
      </div>
      <div>
        <strong>Legal</strong>
        {Object.entries(policies).map(([href, a]) => (
          <a href={href} key={href}>
            {a.title}
          </a>
        ))}
      </div>
      <div>
        <strong>Access</strong>
        <a href="/login">Sign in</a>
        <a href="/signup">Create account</a>
        <a href={contact}>
          Contact <ArrowUpRight />
        </a>
      </div>
      <small>© 2026 Tanvish Reddy · Telangana, India</small>
    </footer>
  )
}
function Sky() {
  return (
    <div className="atmosphere" aria-hidden>
      {Array.from({ length: 48 }, (_, i) => (
        <i
          key={i}
          style={{
            left: ((i * 31.73 + 4) % 99) + '%',
            top: ((i * 73.21 + 2) % 25) + 1 + '%',
            animationDelay: -i * 0.72 + 's',
            animationDuration: 2 + (i % 6) + 's',
          }}
        />
      ))}
      <span className="meteor" />
      <span className="meteor far" />
      <svg
        className="birds"
        width="140"
        height="56"
        viewBox="0 0 140 56"
        fill="none"
        stroke="#31213d"
        strokeWidth="2"
        shapeRendering="crispEdges"
      >
        {[
          [2, 19],
          [35, 7],
          [67, 26],
          [93, 16],
          [113, 30],
        ].map(([x, y], i) => (
          <g key={x} transform={'translate(' + x + ',' + y + ')'}>
            <path style={{ animationDelay: -i * 0.21 + 's' }} d="M0 0h4v2h3v2h2v-2h3V0h4" />
          </g>
        ))}
      </svg>
    </div>
  )
}
function Providers({ full = false }: { full?: boolean }) {
  const [id, select] = useState<Preset>('gemini')
  const item = presets[id]
  return (
    <section className={'wrap model-section reveal ' + (full ? 'full' : '')}>
      {!full && (
        <>
          <div className="overline">
            <CodeXml />
            Bring your own AI
          </div>
          <h2>Choose the model for the job.</h2>
        </>
      )}
      <div className="model-picker">
        <div>
          {providerIds.map((key) => (
            <button key={key} aria-pressed={key === id} onClick={() => select(key)}>
              <ProviderIcon id={key} />
              {presets[key].name}
            </button>
          ))}
        </div>
        <div key={id} className="model-body">
          <div>
            <h3>{id === 'custom' ? 'OpenAI-compatible' : item.name}</h3>
            <p>
              {id === 'custom'
                ? 'Use a public HTTPS API or connect through SSH to a compatible model on your server.'
                : 'Choose ' +
                  item.name +
                  ' in the agent panel, paste your ' +
                  item.company +
                  ' API key and select a model. CloudX fills in the endpoint and uses the ' +
                  item.protocol +
                  ' API.'}
            </p>
            {item.keys ? (
              <a className="textlink" target="_blank" rel="noreferrer" href={item.keys}>
                Get an API key
                <ArrowUpRight />
              </a>
            ) : (
              <a href="/docs#section-5" className="textlink">
                Read setup guide
                <ArrowRight />
              </a>
            )}
          </div>
          <div className="model-details">
            <small>API base</small>
            <code>{item.base || 'Your endpoint URL'}</code>
            <small>{id === 'custom' ? 'Protocol' : 'Suggested model'}</small>
            <code>{item.models[0] ?? item.protocol}</code>
          </div>
        </div>
      </div>
      {full && (
        <p>
          Your provider controls availability and billing. You can enter a different model
          identifier at any time. The connection test checks that the model can return a structured
          response.
        </p>
      )}
    </section>
  )
}
const questions = [
  [
    'Do I need to install anything on my server?',
    'For basic editing and terminals, you need SSH, SFTP and a shell. There’s no CloudX daemon to install. Your project still needs its own build tools and dependencies.',
  ],
  [
    'Can I use CloudX without AI?',
    'Yes. Open a workspace, edit files, run commands and inspect Git changes without connecting a model.',
  ],
  [
    'Where does my code go?',
    'Files stay on your server. Open files and terminal traffic pass through the CloudX backend. If you use a model, the prompt and selected files go to the provider you choose.',
  ],
  [
    'Can I save my SSH key?',
    'Yes. Create a password-protected vault and choose which credentials to save. Otherwise, credentials are used only for the active connection.',
  ],
]
function Faq() {
  return (
    <section className="wrap faq reveal">
      <h2>Common questions</h2>
      <div>
        {questions.map(([q, a]) => (
          <details key={q}>
            <summary>
              {q}
              <ChevronRight />
            </summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
const pages = {
  '/workspace': {
    heading: 'Your remote workspace.',
    lead: 'Open an existing project over SSH. Edit its files, work in a shell and inspect changes from one browser tab.',
    icon: Terminal,
  },
  '/providers': {
    heading: 'Your key. Your model.',
    lead: 'Connect a model you already use. Each workspace has its own provider settings and credentials.',
    icon: KeyRound,
  },
  '/security': {
    heading: 'Know what has access.',
    lead: 'Your browser, the CloudX server and your remote machine each play a part. Here’s what crosses those boundaries.',
    icon: ShieldCheck,
  },
}
function Security() {
  const controls: [typeof KeyRound, string, string][] = [
    [
      Fingerprint,
      'Server identity',
      'CloudX checks the SSH host key before authentication. Compare the fingerprint on first use and verify any change with your server administrator.',
    ],
    [
      KeyRound,
      'Credential storage',
      'Credentials stay in session memory unless you choose to save them. A separate vault password protects a random master key using Argon2id. Records use AES-256-GCM. The server handles decrypted credentials during use.',
    ],
    [
      Server,
      'Network boundaries',
      'Direct connections use validated public addresses. Private addresses and platform services are restricted. Remote loopback models and previews use your SSH connection. Use a restricted development account.',
    ],
    [
      FileLock2,
      'Model context',
      'Select which saved files to share. CloudX checks for likely secrets and exclusions, but you should still inspect the selection. Model responses can be wrong. Review commands before running them.',
    ],
    [
      LockKeyhole,
      'Development deployment',
      'The current development database connection is unencrypted. Account and workspace metadata travel over that connection. Keep sensitive projects off this installation until verified database TLS is enabled.',
    ],
    [
      BookOpen,
      'Report a concern',
      'Contact hi@tanvish.dev with the feature, time and a description of the issue. Please omit credentials, private code and personal information.',
    ],
  ]
  return (
    <section className="wrap controls">
      {controls.map(([Icon, title, body]) => (
        <article key={title} className="reveal">
          <Icon />
          <h2>{title}</h2>
          <p>{body}</p>
        </article>
      ))}
    </section>
  )
}
export function Site({ user, path }: { user?: Account | null; path: string }) {
  const [tour, setTour] = useState(false)
  const { paused, pause } = usePageMotion(tour)
  const action = user ? '/app' : '/signup'
  const page = pages[path as keyof typeof pages]
  return (
    <div className={'public-site ' + (path === '/' ? 'home ' : '') + (paused ? 'paused' : '')}>
      <div className="page-progress" aria-hidden />
      <a href="#main" className="skip">
        Skip to content
      </a>
      <Header path={path} user={user} />
      <div id="main" />
      {path === '/' ? (
        <main>
          <section className="hero">
            <Sky />
            <div className="wrap hero-inner">
              <div className="pitch">
                <h1>
                  Your server.
                  <br />
                  <em>Your IDE.</em>
                  <span className="cursor" aria-hidden />
                </h1>
                <p>
                  Connect over SSH, edit code, and run AI agents with your own models. All in your
                  browser.
                </p>
                <div className="hero-buttons">
                  <a className="cta" href={action}>
                    {user ? 'Open workspace' : 'Start coding'} <ArrowRight />
                  </a>
                  <button className="tour-button" onClick={() => setTour(true)}>
                    <CirclePlay />
                    Take a tour
                  </button>
                </div>
              </div>
              <div className="horizon">
                <a href="#workflow">
                  <ArrowDown /> Scroll to explore
                </a>
                <button
                  type="button"
                  aria-label={paused ? 'Play animation' : 'Pause animation'}
                  title={paused ? 'Play animation' : 'Pause animation'}
                  onClick={() => pause(!paused)}
                >
                  {paused ? <Play /> : <Pause />}
                </button>
              </div>
            </div>
          </section>
          <Workflow />
          <Providers />
          <Faq />
        </main>
      ) : policies[path] ? (
        <ArticleView article={policies[path]} />
      ) : path === '/docs' ? (
        <ArticleView article={guides} legal={false} />
      ) : (
        <main>
          <section className="page-banner">
            <div className="wrap">
              <div className="overline">
                <page.icon />
                {pageTitles[path]}
              </div>
              <h1>{page.heading}</h1>
              <p>{page.lead}</p>
            </div>
          </section>
          {path === '/workspace' ? (
            <>
              <Workflow compact />
              <Faq />
            </>
          ) : path === '/providers' ? (
            <Providers full />
          ) : (
            <Security />
          )}
        </main>
      )}
      {!policies[path] && (
        <div className="wrap final-call reveal">
          <h2>Open your workspace.</h2>
          <a className="cta" href={action}>
            Start coding
            <ArrowRight />
          </a>
        </div>
      )}
      <Footer />
      {tour && <Tour paused={paused} close={() => setTour(false)} href={action} />}
    </div>
  )
}
