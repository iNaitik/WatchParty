# WatchParty frontend

A React and Vite client for the WatchParty FastAPI service. The browser uses the same origin for REST requests, native video streams and room WebSockets.

## Run locally

Use Node.js 22.13 or later on the 22.x line, or Node.js 24 or later. Start the project's configured PostgreSQL database first. The existing backend needs its dependencies, settings and database migrations in place.

From the project root, start FastAPI in one PowerShell terminal.

```powershell
cd backend
.\venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

Start the frontend in a second terminal.

```powershell
cd frontend
npm ci
npm run dev
```

Open **http://localhost:5173**. Use that hostname consistently in each browser session. For a two-person local test, use separate browser profiles or a private window so each user has their own cookie.

| Setting | Purpose | Default |
| --- | --- | --- |
| `WATCHPARTY_BACKEND_URL` | FastAPI upstream used by the Vite development and preview proxies | `http://127.0.0.1:8000` |
| `VITE_API_BASE_URL` | Browser-visible base for REST, streaming and sockets, set at build time | `/api` |

To change the upstream, set `$env:WATCHPARTY_BACKEND_URL` in the terminal before starting Vite. The proxy strips `/api` and preserves the browser's WebSocket Origin. Port 5173 matches the backend's origin allowlist.

Run `npm run lint` and `npm run build` inside this directory. To inspect the build locally, stop the development server and run `npm run preview`.

For a deployed build, configure the web server to serve `dist/`, fall back to `index.html` for React routes, and forward `/api/` to FastAPI after removing the prefix. Forward cookies, Range headers and WebSocket upgrades. Add the deployed frontend origin to the backend's WebSocket allowlist. A direct cross-origin API deployment also requires credentialed CORS for the frontend origin and DELETE requests.

## Client structure

| Files | Responsibility |
| --- | --- |
| `src/App.jsx` | Routes, current profile, session expiry, cross-tab sign-out and protected navigation |
| `src/lib/api.js` | Credentialed requests, Bearer auth, FastAPI error details and URLs for sockets and streams |
| `src/pages/Home.jsx`, `Auth.jsx`, `Dashboard.jsx` | Landing, registration and login, hosted and joined room lists, and invitation-code entry |
| `src/pages/Room.jsx` | Membership lookup, one socket per mounted room, room actions and the latest playback state |
| `src/components/Player.jsx`, `Chat.jsx` | Native video streaming, playback controls, autoplay recovery and live messages |
| `src/index.css`, `src/components/Icon.jsx` | Responsive layout, theme, focus styles and interface icons |

Login sets the HTTP-only cookie and returns the REST token. The client stores the REST token in local storage and validates the profile through `GET /auth/me`. The browser supplies the cookie to the socket and video element. The invitation URL carries only the room code and survives a login or registration redirect.

The room starts with `current_video_id` from `GET /rooms/me`. After `auth_success`, the socket can deliver a newer selection and playback position. The player retains the latest state while metadata loads and accounts for elapsed playing time. User controls publish commands. Applying an incoming command updates the video locally. A user gesture can resume playback when the browser blocks autoplay. Chat displays “Room member” because the server sends message text without a sender identity or chat history.

## Integration checks and backend findings

Checked in two isolated Chrome profiles against an unchanged copy of FastAPI, the project's migrations, and a disposable PostgreSQL database.

- Verified registration, login, protected routing, rejected Bearer session cleanup, invitation flow, named creation, hosted and joined listings, and room re-entry.
- Verified host upload persisted, selected MP4 loaded for a participant, and an authenticated 16-byte Range request returned HTTP 206 and exactly 16 bytes.
- Verified cookie-authenticated socket acceptance, manual sync correcting the player position, and restoration of playing and paused state after reconnecting. Verified outgoing play, pause, seek and chat events. Live delivery between two connected users is blocked by the server error below.
- Verified participant membership removal and host-confirmed database deletion through the UI. The frontend checks membership after an ambiguous HTTP failure. Socket cleanup and removal of uploaded files can still fail after the database transaction commits.
- Verified logout removed the cookie and local session, and a fresh login worked. Checked the landing layout at desktop and mobile sizes. Browser autoplay policies vary by device. A gesture-required autoplay recovery was not independently verified across browsers.

### Backend fixes

1. In `backend/routers/websockets.py`, initialize the connection registry as a dictionary and register each socket in its user's set. `backend/room_manager.py` already expects a mapping from user IDs to sets of sockets. The current plain set causes exceptions during broadcast and disconnect. Upload can return HTTP 500 after saving the video. Chat and playback currently disconnect their sender.
2. In the WebSocket endpoint, fetch both the room and membership **inside** the database session context. Handle a missing room before reading its video ID. Reopening the session outside its context left database connections idle in transactions and exhausted the five-connection pool during repeated browser connections.
3. In `backend/utils.py`, generate the dummy login hash with the same password hasher used for accounts. An unknown email currently produces HTTP 500 from an unrecognized hash. The login endpoint should return its intended invalid-credentials response.
4. In `backend/main.py`, allow DELETE if using a direct cross-origin API. The default frontend proxy supports the existing leave and delete routes with the current CORS settings.

## Landing artwork

`src/assets/movie-night.jpg` was generated with the built-in image tool. The prompt was “Wide cinematic 35mm still for a private movie-night website. A small vintage cream car seen from behind parked on a ridge overlooking a winding mountain valley at blue hour. Distant layered indigo mountains fading into a dusty peach horizon, sparse silhouettes of pines on the right, tiny red taillights. Intentional film grain, subdued warm highlights, atmospheric original analog road movie cinematography. Frame as a landscape photograph with car on the lower right third. No text, logos, graphics, people or borders.”
