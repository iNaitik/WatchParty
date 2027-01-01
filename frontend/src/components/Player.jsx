import { useCallback, useEffect, useRef, useState } from 'react'
import { streamUrl } from '../lib/api'
import Icon from './Icon'

function timestamp(seconds) {
  const whole = Math.floor(seconds || 0)
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0')
}

export default function Player({ videoId, playback, connected, onCommand, onSync }) {
  const ref = useRef(null)
  const frame = useRef(null)
  const hideTimer = useRef(null)
  const [duration, setDuration] = useState(0)
  const [position, setPosition] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(false)
  const [blocked, setBlocked] = useState(false)
  const [error, setError] = useState('')
  const [fullscreen, setFullscreen] = useState(false)
  const [controlsVisible, setControlsVisible] = useState(true)
  const enabled = connected && duration > 0 && !error
  const seekable = Number.isFinite(duration) && duration > 0

  const clearHideTimer = useCallback(() => {
    if (hideTimer.current) {
      clearTimeout(hideTimer.current)
      hideTimer.current = null
    }
  }, [])

  const scheduleHide = useCallback(() => {
    clearHideTimer()
    if (document.fullscreenElement !== frame.current) return
    hideTimer.current = setTimeout(() => {
      setControlsVisible(false)
    }, 2500)
  }, [clearHideTimer])

  const revealControls = useCallback(() => {
    setControlsVisible(true)
    scheduleHide()
  }, [scheduleHide])

  useEffect(() => {
    function onFullscreenChange() {
      const active = document.fullscreenElement === frame.current
      setFullscreen(active)
      setControlsVisible(true)
      clearHideTimer()
      if (active) {
        hideTimer.current = setTimeout(() => {
          setControlsVisible(false)
        }, 2500)
      }
    }
    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange)
      clearHideTimer()
    }
  }, [clearHideTimer])

  const apply = useCallback(() => {
    const video = ref.current
    if (!video || !video.readyState) return
    if (!connected) {
      video.pause()
      return
    }
    const elapsed = playback.playing ? (performance.now() - playback.at) / 1000 : 0
    const target = Math.min(video.duration, playback.position + elapsed)
    if (Math.abs(video.currentTime - target) > (playback.seek ? 0.02 : 0.35))
      video.currentTime = target
    if (playback.playing && target < video.duration) {
      video
        .play()
        .then(() => setBlocked(false))
        .catch((err) => {
          if (err.name === 'NotAllowedError') setBlocked(true)
          else if (err.name !== 'AbortError') setError('This video could not be played.')
        })
    } else {
      video.pause()
      setBlocked(false)
    }
  }, [connected, playback])

  useEffect(() => {
    apply()
  }, [apply])

  function toggle() {
    const video = ref.current
    if (!enabled) return
    if (blocked && playback.playing) {
      apply()
      onSync()
    } else if (video.paused) {
      const start = video.ended ? 0 : video.currentTime
      if (!onCommand('play', start)) return
      if (video.ended) video.currentTime = 0
      video.play().catch((err) => {
        if (err.name === 'NotAllowedError') setBlocked(true)
      })
    } else if (onCommand('pause', video.currentTime)) video.pause()
  }

  function toggleFullscreen() {
    const action = document.fullscreenElement
      ? document.exitFullscreen()
      : frame.current.requestFullscreen()
    action.catch(() => {})
  }

  const hideControls = fullscreen && !controlsVisible && !blocked && !error

  return (
    <div
      className={'player' + (hideControls ? ' controls-hidden' : '')}
      ref={frame}
      onMouseMove={fullscreen ? revealControls : undefined}
      onMouseDown={fullscreen ? revealControls : undefined}
      onTouchStart={fullscreen ? revealControls : undefined}
      onKeyDown={fullscreen ? revealControls : undefined}
      onMouseLeave={
        fullscreen
          ? () => {
              clearHideTimer()
              setControlsVisible(false)
            }
          : undefined
      }
    >
      <div className="screen">
        <video
          ref={ref}
          src={streamUrl(videoId)}
          crossOrigin="use-credentials"
          preload="metadata"
          playsInline
          muted={muted}
          onLoadedMetadata={(e) => {
            setDuration(e.currentTarget.duration)
            apply()
          }}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(e) => setPosition(e.currentTarget.currentTime)}
          onDurationChange={(e) => setDuration(e.currentTarget.duration || 0)}
          onEnded={(e) => {
            if (connected && playback.playing && playback.local)
              onCommand('pause', e.currentTarget.currentTime)
          }}
          onError={() =>
            setError('Video unavailable. Check your session, connection, and MP4 format.')
          }
        />
        {blocked && connected && (
          <button className="screen-action primary" onClick={toggle}>
            <Icon name="play" /> Join playback
          </button>
        )}
        {error && (
          <div className="screen-error" role="alert">
            <p>{error}</p>
            <button
              className="primary"
              onClick={() => {
                setError('')
                ref.current.load()
              }}
            >
              Reload video
            </button>
          </div>
        )}
      </div>
      <div
        className="transport"
        onFocus={fullscreen ? revealControls : undefined}
        onInput={fullscreen ? revealControls : undefined}
      >
        <button
          className="icon-button"
          onClick={toggle}
          disabled={!enabled}
          aria-label={playing ? 'Pause' : 'Play'}
        >
          <Icon name={playing ? 'pause' : 'play'} />
        </button>
        <span className="mono">{timestamp(position)}</span>
        <input
          type="range"
          aria-label="Seek video"
          min="0"
          max={seekable ? duration : 0}
          step="0.1"
          value={seekable ? Math.min(position, duration) : 0}
          disabled={!enabled || !seekable}
          onChange={(e) => {
            const time = Number(e.target.value)
            if (onCommand('seek', time)) {
              ref.current.currentTime = time
              setPosition(time)
            }
          }}
        />
        <span className="mono">{seekable ? timestamp(duration) : '–:––'}</span>
        <button
          className="icon-button"
          aria-label={muted ? 'Unmute' : 'Mute'}
          onClick={() => setMuted(!muted)}
        >
          <Icon name={muted ? 'mute' : 'volume'} />
        </button>
        {document.fullscreenEnabled && (
          <button
            className="icon-button"
            aria-label={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            onClick={toggleFullscreen}
          >
            {fullscreen ? (
              <svg
                aria-hidden="true"
                width={18}
                height={18}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinejoin="round"
                strokeLinecap="round"
              >
                <path d="M4 9h5V4m11 5h-5V4M4 15h5v5m11-5h-5v5" />
              </svg>
            ) : (
              <Icon name="expand" />
            )}
          </button>
        )}
      </div>
    </div>
  )
}
