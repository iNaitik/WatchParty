import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Icon from '../components/Icon'
import Chat from '../components/Chat'
import Player from '../components/Player'
import { api, socketUrl } from '../lib/api'

function snapshot(position = 0, playing = false, seek = true) {
  return { position, playing, at: performance.now(), seek }
}

export default function Room({ user }) {
  const { roomId } = useParams()
  const [room, setRoom] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    api('/rooms/me', { signal: controller.signal })
      .then((rooms) => {
        const memberRoom = rooms.find((item) => item.room_id === roomId)
        if (!memberRoom)
          throw new Error('This room is unavailable. Use an invitation code to join a room.')
        setRoom(memberRoom)
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message)
      })
    return () => controller.abort()
  }, [roomId, attempt])

  if (room) return <WatchRoom room={room} host={room.created_by === user.user_id} />

  return (
    <main className="page container narrow">
      <Link className="back" to="/dashboard">
        <Icon name="back" size={16} /> My rooms
      </Link>
      <h1>{error ? 'Room unavailable' : 'Opening room…'}</h1>
      {error && (
        <>
          <p role="alert" className="error">
            {error}
          </p>
          <button
            className="primary"
            onClick={() => {
              setError('')
              setAttempt(attempt + 1)
            }}
          >
            Try again
          </button>
        </>
      )}
    </main>
  )
}

function WatchRoom({ room, host }) {
  const navigate = useNavigate()
  const [videoId, setVideoId] = useState(room.current_video_id)
  const [playback, setPlayback] = useState(() => snapshot())
  const [status, setStatus] = useState('Connecting')
  const [attempt, setAttempt] = useState(0)
  const [messages, setMessages] = useState([])
  const [error, setError] = useState('')
  const [copied, setCopied] = useState('')
  const [uploadNotice, setUploadNotice] = useState('')
  const [busy, setBusy] = useState('')
  const socket = useRef(null)
  const authenticated = useRef(false)
  const messageId = useRef(0)
  const picker = useRef(null)
  const connected = status === 'Connected'
  const path = '/rooms/' + room.room_id
  const invite = window.location.origin + '/dashboard?join=' + room.room_code

  const append = useCallback((message, mine) => {
    const item = { id: ++messageId.current, message, mine }
    setMessages((list) => [...list.slice(-99), item])
  }, [])

  const updatePlayback = useCallback((type, position, local = false) => {
    const at = performance.now()
    setPlayback((last) => ({
      position,
      playing: type === 'seek' ? last.playing : type === 'play',
      at,
      seek: type === 'seek',
      local,
    }))
  }, [])

  useEffect(() => {
    let ws
    const timer = setTimeout(() => {
      ws = new WebSocket(socketUrl(room.room_id))
      socket.current = ws
      ws.onmessage = (event) => {
        let data
        try {
          data = JSON.parse(event.data)
        } catch {
          setError('Unreadable room event.')
          return
        }
        if (data.type === 'auth_success') {
          authenticated.current = true
          setStatus('Connected')
        } else if (data.error) setError(data.error)
        else if (authenticated.current) {
          if (data.type === 'video_selected') {
            setVideoId(data.video_id)
            setPlayback(snapshot(data.position, data.is_playing))
          } else if (data.type === 'sync_state')
            setPlayback(snapshot(data.position, data.is_playing))
          else if (data.type === 'chat') append(data.message, false)
          else if (['play', 'pause', 'seek'].includes(data.type))
            updatePlayback(data.type, data.position)
        }
      }
      ws.onclose = () => {
        authenticated.current = false
        setStatus('Disconnected')
      }
    }, 0)
    return () => {
      clearTimeout(timer)
      authenticated.current = false
      socket.current = null
      if (ws) {
        ws.onmessage = null
        ws.onclose = null
        ws.close()
      }
    }
  }, [room.room_id, attempt, append, updatePlayback])

  function send(data) {
    if (!authenticated.current || socket.current?.readyState !== WebSocket.OPEN) return false
    socket.current.send(JSON.stringify(data))
    return true
  }

  function command(type, position) {
    if (!send({ type, position })) return false
    updatePlayback(type, position, true)
    return true
  }

  function sync() {
    send({ type: 'sync_request' })
  }

  async function upload(event) {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file) return
    if (!/\.mp4$/i.test(file.name) || file.size === 0 || file.size > 100_000_000) {
      setError('Choose a nonempty MP4 file up to 100 MB.')
      return
    }
    setBusy('upload')
    setError('')
    setUploadNotice('')
    let uploadError
    const body = new FormData()
    body.append(
      'file',
      file.type === 'video/mp4' ? file : file.slice(0, file.size, 'video/mp4'),
      file.name,
    )
    try {
      await api(path + '/videos', { method: 'POST', body })
    } catch (err) {
      uploadError = err
    }
    try {
      const items = await api('/rooms/me')
      const selected = items.find((item) => item.room_id === room.room_id)?.current_video_id
      if (selected && selected !== videoId) {
        setVideoId(selected)
        if (uploadError) {
          setPlayback(snapshot())
          setUploadNotice(
            'Video saved. The room update failed. Other viewers may need to reconnect.',
          )
        }
      } else if (uploadError) setError(uploadError.message)
    } catch (err) {
      setError(uploadError?.message || err.message)
    } finally {
      setBusy('')
    }
  }

  async function remove() {
    if (host && !window.confirm('Delete “' + room.room_name + '” and its videos for everyone?'))
      return
    setBusy('remove')
    setError('')
    try {
      await api(host ? path : path + '/members/me', { method: 'DELETE' })
      navigate('/dashboard', { replace: true })
    } catch (err) {
      try {
        const rooms = await api('/rooms/me')
        if (!rooms.some((item) => item.room_id === room.room_id)) {
          navigate('/dashboard', { replace: true })
          return
        }
      } catch {
        /* Display the original error below. */
      }
      setError(err.message)
    } finally {
      setBusy('')
    }
  }

  return (
    <main className="container page">
      <Link className="back" to="/dashboard">
        <Icon name="back" size={16} /> My rooms
      </Link>
      <div className="room-heading">
        <div>
          <h1>{room.room_name}</h1>
          <div className="room-meta">
            <span className="meta-pill" role="status">
              <span
                className={
                  'status-dot ' +
                  (connected ? 'online' : status === 'Disconnected' ? 'offline' : '')
                }
              />
              {status}
            </span>
            <span className="meta-pill mono">{room.room_code}</span>
            <span className="meta-pill role">{host ? 'Host' : 'Member'}</span>
          </div>
        </div>
        <button
          className="primary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(invite)
              setCopied('Invitation link copied.')
            } catch {
              setCopied('Copy this invitation link: ' + invite)
            }
          }}
        >
          <Icon name="link" size={16} /> Copy invitation link
        </button>
      </div>

      {copied && (
        <p role="status" className="notice">
          {copied}
        </p>
      )}
      {uploadNotice && (
        <p role="status" className="notice">
          {uploadNotice}
        </p>
      )}
      {status === 'Disconnected' && (
        <p className="notice" role="status">
          Room connection lost.{' '}
          <button
            className="text-button"
            onClick={() => {
              setStatus('Connecting')
              setAttempt(attempt + 1)
            }}
          >
            Reconnect
          </button>{' '}
          or sign in again.
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <div className="watch-layout">
        <section className="watch-main" aria-label="Room video">
          {videoId ? (
            <Player
              key={videoId}
              videoId={videoId}
              playback={playback}
              connected={connected}
              onCommand={command}
              onSync={sync}
            />
          ) : (
            <div className="empty-screen">
              <span className="room-icon-box">
                <Icon name="film" size={26} />
              </span>
              <h2>No video selected</h2>
              <p>
                {host
                  ? 'Upload an MP4 to start watching together.'
                  : 'Your host can upload an MP4 for the room.'}
              </p>
            </div>
          )}
          <div className="player-actions">
            {host && (
              <>
                <input
                  className="hidden"
                  ref={picker}
                  type="file"
                  aria-label="Choose MP4 video"
                  accept="video/mp4,.mp4"
                  onChange={upload}
                />
                <button
                  className="flame-btn"
                  disabled={!!busy}
                  onClick={() => picker.current.click()}
                >
                  <Icon name="upload" size={16} />
                  {busy === 'upload' ? 'Uploading video…' : 'Upload MP4 video'}
                </button>
              </>
            )}
            <button className="quiet" disabled={!connected || !videoId} onClick={sync}>
              <Icon name="sync" size={16} /> Sync with room
            </button>
          </div>
        </section>

        <Chat
          connected={connected}
          messages={messages}
          onSend={(message) => {
            if (!send({ type: 'chat', message })) return false
            append(message, true)
            return true
          }}
        />
      </div>

      <div className="room-footer">
        <button className="danger" onClick={remove} disabled={!!busy}>
          {busy === 'remove' ? 'Please wait…' : host ? 'Delete room' : 'Leave room'}
        </button>
      </div>
    </main>
  )
}
