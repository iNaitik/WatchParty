import { useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { api, setToken } from '../lib/api'
import Icon from '../components/Icon'
import { FlameBadge } from '../components/Stickers'

export default function Auth({ register = false, signedIn }) {
  const { state } = useLocation()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState(false)
  if (signedIn) return <Navigate replace to={state?.from || '/dashboard'} />

  async function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const email = form.get('email').trim()
    const password = form.get('password')
    setError('')
    setBusy(true)
    try {
      if (register && !created) {
        const username = form.get('username').trim()
        if (username.length < 3) throw new Error('Enter a name with at least 3 characters.')
        await api('/auth/register', {
          method: 'POST',
          anonymous: true,
          json: { email, password, username },
        })
        setCreated(true)
      }
      const result = await api('/auth/login', {
        method: 'POST',
        anonymous: true,
        json: { email, password },
      })
      setToken(result.access_token)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const signup = register && !created
  return (
    <main className="page container auth-page">
      <div className="auth-card">
        <span className="auth-pill">
          <FlameBadge size={16} />
          {signup ? 'New Member' : 'Welcome Back'}
        </span>
        <h1>{signup ? 'Create an account' : 'Sign in'}</h1>
        <p>
          {created
            ? 'Your account is ready. Sign in to continue.'
            : state?.required
              ? 'Sign in to open your watch party.'
              : signup
                ? 'Host a private room for your next movie night.'
                : 'Sign in to your watch rooms.'}
        </p>
        <form onSubmit={submit} className="form-stack">
          {signup && (
            <label>
              Username
              <input
                name="username"
                required
                minLength={3}
                maxLength={50}
                autoComplete="username"
                placeholder="Your display name"
              />
            </label>
          )}
          <label>
            Email address
            <input
              name="email"
              type="email"
              required
              maxLength={255}
              autoComplete="email"
              placeholder="you@example.com"
            />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              required
              minLength={signup ? 8 : 1}
              maxLength={signup ? 128 : undefined}
              autoComplete={signup ? 'new-password' : 'current-password'}
              placeholder={signup ? 'At least 8 characters' : 'Enter password'}
            />
          </label>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <button className="primary" disabled={busy}>
            {busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'}{' '}
            <Icon name="arrow" size={16} />
          </button>
        </form>
        <p className="auth-switch">
          {register ? 'Already have an account?' : 'New to WatchParty?'}{' '}
          <Link to={register ? '/login' : '/register'} state={state}>
            {register ? 'Sign in' : 'Sign up'}
          </Link>
        </p>
      </div>
    </main>
  )
}
