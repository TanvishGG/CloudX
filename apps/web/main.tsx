import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { ArrowLeft, ArrowRight, Mail, KeyRound, UserRound, Sun, Moon } from 'lucide-react'
import '@fontsource-variable/inter/index.css'
import type { AuthState } from '@cloudx/protocol'
import { api, googleLogin, message } from './api'
import './style.css'
import 'lenis/dist/lenis.css'
import './site.css'
import { Site } from './Site'
const Workbench = lazy(() => import('./Workbench'))

function Google() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.09-1.93 3.27-4.77 3.27-8.1z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.78c-.98.66-2.23 1.05-3.71 1.05-2.86 0-5.29-1.93-6.16-4.53H2.15v2.84A11 11 0 0 0 12 23z"
      />
      <path fill="#FBBC05" d="M5.84 14.09a6.6 6.6 0 0 1 0-4.18V7.07H2.15a11 11 0 0 0 0 9.86z" />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.55 10.55 0 0 0 12 1a11 11 0 0 0-9.85 6.07L5.84 9.9C6.71 7.3 9.14 5.38 12 5.38z"
      />
    </svg>
  )
}
function Login({ auth }: { auth: AuthState }) {
  const [register, setRegister] = useState(location.pathname === '/signup')
  const [email, setEmail] = useState(''),
    [code, setCode] = useState(''),
    [name, setName] = useState('')
  const [verify, setVerify] = useState(false),
    [busy, setBusy] = useState(false),
    [timer, setTimer] = useState(0)
  const [error, setError] = useState(() => {
    const reason = new URLSearchParams(location.search).get('error')
    return reason === 'link'
      ? 'Sign in by email first. You can link Google in your account.'
      : reason
        ? 'Google sign-in failed. Please try again.'
        : ''
  })
  useEffect(() => {
    if (timer > 0) {
      const t = setTimeout(() => setTimer(timer - 1), 1000)
      return () => clearTimeout(t)
    }
  }, [timer])
  async function act(fn: () => Promise<void>) {
    setError('')
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  const request = async () => {
    if (!auth.smtp) throw Error('Email sign-in is currently unavailable. Please try again later.')
    await api('auth/request', { email })
    setCode('')
    setVerify(true)
    setTimer(60)
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    void act(
      verify
        ? async () => {
            await api('auth/verify', { email, code, name: register ? name : undefined })
            location.replace('/app')
          }
        : request,
    )
  }
  return (
    <main className="login">
      <section className="account">
        <a href="/" className="brand">
          <img src="/mark.svg" alt="" />
          CloudX
        </a>
        <form className="signin" onSubmit={submit}>
          {verify && (
            <button
              type="button"
              className="link back"
              onClick={() => {
                setVerify(false)
                setError('')
              }}
            >
              <ArrowLeft size={15} />
              Change email
            </button>
          )}
          <h1>{verify ? 'Check your email' : register ? 'Create your account' : 'Welcome back'}</h1>
          <p className="subtitle">
            {verify ? (
              <>
                Enter the 6-digit code sent to <strong>{email}</strong>. It expires in 10 minutes.
              </>
            ) : register ? (
              'Set up your CloudX workspace.'
            ) : (
              'Sign in to your CloudX workspace.'
            )}
          </p>
          {!verify && (
            <>
              {auth.google && (
                <>
                  <button
                    className="google"
                    disabled={busy}
                    type="button"
                    onClick={() =>
                      act(async () => {
                        await googleLogin()
                      })
                    }
                  >
                    <Google />
                    Continue with Google
                  </button>
                  <div className="or">or</div>
                </>
              )}
              {register && (
                <label>
                  Full name
                  <span className="field">
                    <UserRound />
                    <input
                      required
                      maxLength={100}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      autoComplete="name"
                      placeholder="Your name"
                    />
                  </span>
                </label>
              )}
              <label>
                Email address
                <span className="field">
                  <Mail />
                  <input
                    required
                    type="email"
                    maxLength={254}
                    placeholder="you@example.com"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </span>
              </label>
            </>
          )}
          {verify && (
            <label>
              Verification code
              <span className="field">
                <KeyRound />
                <input
                  required
                  autoFocus
                  value={code}
                  autoComplete="one-time-code"
                  placeholder="000000"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  onChange={(e) => setCode(e.target.value)}
                />
              </span>
            </label>
          )}
          <button className="primary" disabled={busy}>
            {busy
              ? 'Please wait…'
              : verify
                ? 'Verify code'
                : register
                  ? 'Create account'
                  : 'Continue with email'}
            <ArrowRight size={17} />
          </button>
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          <div className="signup">
            {verify ? (
              <button
                type="button"
                className="link"
                disabled={busy || timer > 0}
                onClick={() => act(request)}
              >
                Resend code{timer > 0 ? ' in ' + timer + 's' : ''}
              </button>
            ) : (
              <>
                {register ? 'Already have an account?' : 'Don’t have an account?'}{' '}
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    setRegister(!register)
                    setError('')
                  }}
                >
                  {register ? 'Sign in' : 'Sign up'}
                </button>
              </>
            )}
          </div>
          {!verify && (
            <p className="auth-notice">
              By continuing, you agree to the <a href="/terms">Terms of Service</a> and acknowledge
              the <a href="/privacy">Privacy Policy</a>.
            </p>
          )}
        </form>
      </section>
      <div className="scenery" role="img" aria-label="A cat on a rooftop above the bay at sunset" />
    </main>
  )
}
function App() {
  const [auth, setAuth] = useState<AuthState>()
  const [offline, setOffline] = useState(false)
  const [light, setLight] = useState(localStorage.getItem('theme') === 'light')
  useEffect(() => {
    api<AuthState>('auth/me')
      .then((state) => {
        if (state.user && ['/login', '/signup'].includes(location.pathname))
          history.replaceState(null, '', '/app')
        if (!state.user && location.pathname === '/app') history.replaceState(null, '', '/login')
        setAuth(state)
      })
      .catch(() => setOffline(true))
  }, [])
  if (!['/login', '/signup', '/app'].includes(location.pathname))
    return <Site path={location.pathname} user={auth?.user} />
  function toggle() {
    localStorage.setItem('theme', light ? 'dark' : 'light')
    setLight(!light)
  }
  return (
    <div className={light ? 'light' : ''}>
      {offline ? (
        <div className="center">
          Account service unavailable.<button onClick={() => location.reload()}>Retry</button>
        </div>
      ) : !auth ? null : auth.user ? (
        <Suspense fallback={<div className="center">Opening workspace…</div>}>
          <Workbench user={auth.user} google={auth.google} light={light} toggle={toggle} />
        </Suspense>
      ) : (
        <>
          <Login auth={auth} />
          <button className="theme icon" aria-label="Toggle theme" onClick={toggle}>
            {light ? <Moon /> : <Sun />}
          </button>
        </>
      )}
    </div>
  )
}
const container = document.getElementById('root')!
if (container.hasChildNodes()) hydrateRoot(container, <App />)
else createRoot(container).render(<App />)
