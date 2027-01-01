import { Link, useNavigate } from 'react-router-dom'
import Icon from '../components/Icon'
import { ComicFlame, FlameBadge } from '../components/Stickers'
import hostFigure from '../assets/host-figure.jpg'

export default function Home() {
  const navigate = useNavigate()

  function join(event) {
    event.preventDefault()
    const code = new FormData(event.currentTarget).get('code').trim().toUpperCase()
    navigate('/dashboard?join=' + encodeURIComponent(code))
  }

  return (
    <main className="showcase" aria-labelledby="hero-title">
      <section className="hero-center">
        <span className="eyebrow">Built for Movie Night · Zero Lag</span>
        <h1 id="hero-title">The watch party app that keeps everyone in perfect sync</h1>
        <div className="hero-pills">
          <Link className="button primary" to="/dashboard?create=1">
            Create a room <Icon name="arrow" size={16} />
          </Link>
          <Link className="button quiet" to="/dashboard">
            Open My Rooms
          </Link>
        </div>

        <div className="hero-stage">
          <div className="float-stack" aria-hidden="true">
            <div className="notif-card">
              <FlameBadge size={26} />
              <div>
                <strong>WatchParty · Room NIGHT9</strong>
                <span>Host pressed play at 00:14 — everyone synced.</span>
              </div>
            </div>
            <div className="notif-card">
              <FlameBadge size={26} />
              <div>
                <strong>Invite Accepted</strong>
                <span>2 friends joined via 6-character code.</span>
              </div>
            </div>
            <div className="notif-card">
              <FlameBadge size={26} />
              <div>
                <strong>Live Chat</strong>
                <span>&ldquo;Wait, pause—did you see that detail?!&rdquo;</span>
              </div>
            </div>
          </div>

          <span className="sticker-tag sticker-left" aria-hidden="true">
            Synced in 20ms
          </span>
          <ComicFlame className="flame-left" />

          <div className="device-frame">
            <div className="device-sky">
              <div className="device-notch" aria-hidden="true" />
              <div className="device-bubble">
                Stop texting &ldquo;3, 2, 1, play&rdquo; like it&apos;s 2012.
              </div>
              <img
                className="device-host-img"
                src={hostFigure}
                alt="Cool cinema host wearing 3D glasses and holding a tub of popcorn"
                fetchPriority="high"
              />
            </div>
            <div className="device-body">
              <h3>Tonight&apos;s Screening</h3>
              <div className="queue-row">
                <span className="queue-check">
                  <Icon name="check" size={12} />
                </span>
                <span>MP4 uploaded by Host (1080p)</span>
              </div>
              <div className="queue-row">
                <span className="queue-check">
                  <Icon name="check" size={12} />
                </span>
                <span>WebSocket playback locked</span>
              </div>
              <div className="queue-row">
                <span className="queue-check">
                  <Icon name="check" size={12} />
                </span>
                <span>Fullscreen overlay controls ready</span>
              </div>
            </div>
          </div>

          <ComicFlame className="flame-right" />
          <span className="sticker-tag sticker-right" aria-hidden="true">
            6-Char Invite
          </span>

          <div className="float-roast" aria-hidden="true">
            <div className="traffic-dots">
              <span />
              <span />
              <span />
            </div>
            <div className="roast-row">
              <p>
                &ldquo;Your friend is still looking for the link? Send the 6-character code and
                start the movie already.&rdquo;
              </p>
              <img className="roast-avatar" src={hostFigure} alt="" />
            </div>
          </div>
        </div>

        <form className="showcase-invite" onSubmit={join}>
          <input
            name="code"
            aria-label="Invitation code"
            placeholder="Have an invite? Enter 6-char room code"
            className="code"
            autoComplete="off"
            autoCapitalize="characters"
            required
            pattern="[A-Za-z0-9]{6}"
            title="Six letters or numbers"
            maxLength={6}
          />
          <button className="primary" type="submit">
            Join room <Icon name="arrow" size={16} />
          </button>
        </form>
      </section>

      <section className="band-section">
        <h2>Drop a video. Share a code. Done.</h2>
        <p className="band-sub">
          No screen-share compression, no audio echo, and no endless countdowns over voice chat.
        </p>
        <div className="spotlight-grid">
          <article className="spotlight-card">
            <div className="spotlight-visual">
              <span className="bento-icon flame">
                <Icon name="upload" size={18} />
              </span>
              <span className="mono">movie_night_final.mp4</span>
              <span className="meta-pill">HTTP Range Stream · Up to 100 MB</span>
            </div>
            <h3>Upload once, stream smoothly</h3>
            <p>
              Hosts upload any MP4 directly to the room while WatchParty handles instant seeking and
              credentialed playback for every invited viewer.
            </p>
          </article>

          <article className="spotlight-card">
            <div className="spotlight-visual warm">
              <img
                src={hostFigure}
                alt="WatchParty host holding popcorn"
                style={{
                  width: 112,
                  height: 112,
                  borderRadius: 20,
                  border: '2.5px solid #fff',
                  objectFit: 'cover',
                }}
              />
              <span className="meta-pill">Live WebSocket Room Chat</span>
            </div>
            <h3>Stay synced down to the frame</h3>
            <p>
              Play, pause, seek, and live chat broadcast in real time so every reaction lands at the
              exact right second.
            </p>
          </article>
        </div>
        <Link className="button primary" to="/dashboard?create=1">
          Start a WatchParty <Icon name="arrow" size={16} />
        </Link>
      </section>

      <section className="band-section">
        <h2>Built around real-time sync from the first frame</h2>
        <p className="band-sub">
          Everything you need for private movie nights—packaged cleanly with zero clutter.
        </p>
        <div className="bento-grid">
          <div className="bento-card span-2">
            <span className="bento-icon flame">
              <Icon name="bolt" size={18} />
            </span>
            <div>
              <strong>Tight WebSocket Drift Correction</strong>
              <p>
                Automatic elapsed-time compensation keeps late joiners and paused browsers locked to
                the room timeline.
              </p>
            </div>
          </div>
          <div className="bento-card">
            <span className="bento-icon">
              <Icon name="ticket" size={18} />
            </span>
            <div>
              <strong>6-Char Invites</strong>
              <p>Shareable URLs and short codes drop friends straight into your room.</p>
            </div>
          </div>
          <div className="bento-card">
            <span className="bento-icon green">
              <Icon name="expand" size={18} />
            </span>
            <div>
              <strong>True Fullscreen</strong>
              <p>Edge-to-edge theater mode with auto-hiding overlay controls.</p>
            </div>
          </div>
          <div className="bento-card">
            <span className="bento-icon flame">
              <Icon name="chat" size={18} />
            </span>
            <div>
              <strong>Live Room Chat</strong>
              <p>Instant 500-character messaging right beside the screen.</p>
            </div>
          </div>
          <div className="bento-card">
            <span className="bento-icon">
              <Icon name="sync" size={18} />
            </span>
            <div>
              <strong>Manual Re-Sync</strong>
              <p>One click pulls the latest room timestamp if your connection hiccups.</p>
            </div>
          </div>
          <div className="bento-card span-2">
            <span className="bento-icon green">
              <Icon name="film" size={18} />
            </span>
            <div>
              <strong>Private Host &amp; Member Rooms</strong>
              <p>
                Authenticated sessions keep rooms private; hosts manage uploads and cleanup while
                members can join or leave anytime.
              </p>
            </div>
          </div>
        </div>
        <Link className="button primary" to="/register">
          Create free account <Icon name="arrow" size={16} />
        </Link>
      </section>

      <footer className="watermark-footer">
        <div className="watermark-text" aria-hidden="true">
          WatchParty
        </div>
        <div className="footer-character">
          <div className="footer-speech">What&apos;s your excuse now? Press play!</div>
          <img className="footer-avatar" src={hostFigure} alt="WatchParty host mascot" />
        </div>
        <div className="footer-bar">
          <span className="brand">
            <FlameBadge size={20} /> WatchParty · Private synced movie nights
          </span>
          <Link className="button primary small" to="/dashboard?create=1">
            Launch a room
          </Link>
        </div>
      </footer>
    </main>
  )
}
