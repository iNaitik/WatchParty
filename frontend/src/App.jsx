import { useEffect, useState, useSyncExternalStore } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Home from './pages/Home'
import Auth from './pages/Auth'
import Dashboard from './pages/Dashboard'
import Room from './pages/Room'
import { FlameBadge } from './components/Stickers'
import { api, getToken, setToken, subscribeSession } from './lib/api'

function Shell() {
  const token = useSyncExternalStore(subscribeSession, getToken)
  const [profile, setProfile] = useState(null)
  const [retry, setRetry] = useState(0)
  const [notice, setNotice] = useState(
    () => sessionStorage.getItem('watchparty.logoutNotice') || '',
  )
  const [loggingOut, setLoggingOut] = useState(false)
  const location = useLocation()
  const user = token && profile?.token === token ? profile.user : null

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    api('/auth/me', { signal: controller.signal })
      .then((user) => setProfile({ token, user }))
      .catch((error) => {
        if (!controller.signal.aborted) setProfile({ token, error: error.message })
      })
    const payload = token.split('.')[1]
    let timer
    try {
      const { exp } = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
      function checkExpiry() {
        const remaining = exp * 1000 - Date.now()
        if (remaining > 0) timer = setTimeout(checkExpiry, Math.min(remaining, 2_147_483_647))
        else if (getToken() === token) setToken(null)
      }
      if (Number.isFinite(exp)) checkExpiry()
    } catch {
      /* The API validates malformed tokens. */
    }
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [token, retry])

  async function logout() {
    setLoggingOut(true)
    sessionStorage.removeItem('watchparty.logoutNotice')
    try {
      await api('/auth/logout', { method: 'POST' })
    } catch {
      sessionStorage.setItem(
        'watchparty.logoutNotice',
        'Signed out here. The server could not confirm cookie removal.',
      )
    }
    setToken(null)
    window.location.replace('/')
  }

  function protect(page) {
    if (!token)
      return (
        <Navigate
          to="/login"
          replace
          state={{ from: location.pathname + location.search, required: true }}
        />
      )
    if (user) return page
    const error = profile?.token === token && profile.error
    return (
      <main className="page container narrow">
        <h1>{error ? 'Connection interrupted' : 'Opening your account…'}</h1>
        {error && (
          <>
            <p role="alert" className="error">
              {error}
            </p>
            <button
              className="primary"
              onClick={() => {
                setProfile(null)
                setRetry(retry + 1)
              }}
            >
              Try again
            </button>
          </>
        )}
      </main>
    )
  }

  const isHome = location.pathname === '/'
  const isCreate = location.pathname === '/dashboard' && location.search.includes('create=1')
  const isRooms = location.pathname === '/dashboard' && !isCreate
  const isRegister = location.pathname === '/register'

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link className="brand" to="/" aria-label="WatchParty home">
          <FlameBadge size={24} />
          WatchParty
        </Link>
        <div className="nav-right">
          <nav className="nav-links" aria-label="Main navigation">
            <Link to="/" aria-current={isHome ? 'page' : undefined}>
              Overview
            </Link>
            <Link to="/dashboard" aria-current={isRooms ? 'page' : undefined}>
              My Rooms
            </Link>
            <Link to="/dashboard?create=1" aria-current={isCreate ? 'page' : undefined}>
              Host Party
            </Link>
            {!token && (
              <Link to="/register" aria-current={isRegister ? 'page' : undefined}>
                Sign up
              </Link>
            )}
          </nav>
          {token ? (
            <>
              {user && <span className="user-chip">@{user.username}</span>}
              <button className="small quiet" onClick={logout} disabled={loggingOut}>
                {loggingOut ? 'Logging out…' : 'Log out'}
              </button>
            </>
          ) : (
            <Link className="button primary small" to="/login">
              Sign in
            </Link>
          )}
        </div>
      </header>

      {notice && (
        <p role="status" className="notice container">
          {notice}{' '}
          <button
            className="text-button"
            onClick={() => {
              sessionStorage.removeItem('watchparty.logoutNotice')
              setNotice('')
            }}
          >
            Dismiss
          </button>
        </p>
      )}

      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Auth key="login" signedIn={!!token} />} />
        <Route path="/register" element={<Auth key="register" register signedIn={!!token} />} />
        <Route path="/dashboard" element={protect(<Dashboard user={user} />)} />
        <Route
          path="/room/:roomId"
          element={protect(<Room key={location.pathname} user={user} />)}
        />
        <Route
          path="*"
          element={
            <main className="page container narrow">
              <h1>Page not found</h1>
              <p>The page you are looking for does not exist.</p>
              <Link className="button primary" to="/">
                Back to WatchParty
              </Link>
            </main>
          }
        />
      </Routes>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <Shell />
    </BrowserRouter>
  )
}
