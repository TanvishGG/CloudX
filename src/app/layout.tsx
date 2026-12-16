import { lazy, Suspense, useEffect, useState } from 'react'
import { Sun, Moon } from 'lucide-react'
import type { AuthState } from '@/shared/contracts'
import { api } from '@/lib/api'
import { Site } from './(site)/layout'
import { Login } from './(auth)/page'
import { accountPaths } from '@/shared/routes'

const Workbench = lazy(() => import('./(workspace)/page'))

export function App() {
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
  if (!accountPaths.includes(location.pathname))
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
