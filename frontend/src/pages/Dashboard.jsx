import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import Icon from '../components/Icon'
import { api } from '../lib/api'

export default function Dashboard({ user }) {
  const [params] = useSearchParams()
  const invite = params.get('join') || ''
  const [rooms, setRooms] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [retry, setRetry] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    const controller = new AbortController()
    api('/rooms/me', { signal: controller.signal })
      .then(setRooms)
      .catch((err) => {
        if (!controller.signal.aborted) setLoadError(err.message)
      })
    return () => controller.abort()
  }, [retry])

  async function enter(event, action) {
    event.preventDefault()
    const value = new FormData(event.currentTarget).get('value').trim()
    setBusy(action)
    setError('')
    try {
      if (!value) throw new Error('Enter a room name.')
      const room =
        action === 'create'
          ? await api('/rooms', { method: 'POST', json: { room_name: value } })
          : await api('/rooms/' + encodeURIComponent(value.toUpperCase()) + '/join', {
              method: 'POST',
            })
      navigate('/room/' + room.room_id)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy('')
    }
  }

  return (
    <main className="container page">
      <div className="dash-header">
        <div>
          <h1>My rooms</h1>
          <p className="intro">Welcome back, {user.username}. Create a room or enter an invite code.</p>
        </div>
        <span className="meta-pill role">
          <Icon name="bolt" size={14} /> Sync Ready
        </span>
      </div>

      <div className="dash-actions">
        <form className="action-card" onSubmit={(e) => enter(e, 'create')}>
          <label htmlFor="room-name">
            <Icon name="film" size={18} /> Create a room
          </label>
          <div className="inline-form">
            <input
              id="room-name"
              name="value"
              placeholder="Weekend Feature"
              maxLength={100}
              required
              autoFocus={params.has('create')}
            />
            <button className="primary" disabled={!!busy}>
              {busy === 'create' ? 'Creating…' : 'Create'}
            </button>
          </div>
        </form>

        <form className="action-card" onSubmit={(e) => enter(e, 'join')}>
          <label htmlFor="room-code">
            <Icon name="ticket" size={18} /> Join with invite code
          </label>
          <div className="inline-form">
            <input
              id="room-code"
              className="code"
              key={invite}
              name="value"
              defaultValue={invite}
              autoFocus={!!invite}
              placeholder="6-char code"
              pattern="[a-zA-Z0-9]{6}"
              maxLength={6}
              title="Six letters or numbers"
              required
            />
            <button className="flame-btn" disabled={!!busy}>
              {busy === 'join' ? 'Joining…' : 'Join room'}
            </button>
          </div>
        </form>
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {loadError ? (
        <p className="error" role="alert">
          {loadError}{' '}
          <button
            className="text-button"
            onClick={() => {
              setLoadError('')
              setRetry(retry + 1)
            }}
          >
            Retry
          </button>
        </p>
      ) : !rooms ? (
        <p role="status">Loading rooms…</p>
      ) : (
        ['Hosted', 'Joined'].map((group) => {
          const items = rooms.filter(
            (room) => (room.created_by === user.user_id) === (group === 'Hosted'),
          )
          return (
            <section className="room-section" key={group}>
              <div className="room-section-head">
                <h2>{group} rooms</h2>
                <span className="count-pill">{items.length}</span>
              </div>
              {items.length ? (
                <div className="room-grid">
                  {items.map((room) => (
                    <Link className="room-card" key={room.room_id} to={'/room/' + room.room_id}>
                      <span className="room-icon-box">
                        <Icon name={group === 'Hosted' ? 'film' : 'ticket'} size={18} />
                      </span>
                      <span className="room-card-info">
                        <strong>{room.room_name}</strong>
                        <span className="code-badge">CODE · {room.room_code}</span>
                      </span>
                      <Icon name="arrow" size={17} />
                    </Link>
                  ))}
                </div>
              ) : (
                <p>
                  {group === 'Hosted'
                    ? 'Rooms you create will appear here.'
                    : 'Rooms you join with an invitation will appear here.'}
                </p>
              )}
            </section>
          )
        })
      )}
    </main>
  )
}
