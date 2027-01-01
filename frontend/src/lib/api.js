const base = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')
const tokenKey = 'watchparty.session'

export function getToken() {
  return localStorage.getItem(tokenKey)
}

export function setToken(token) {
  if (token) localStorage.setItem(tokenKey, token)
  else localStorage.removeItem(tokenKey)
  window.dispatchEvent(new Event('watchparty-session'))
}

export function subscribeSession(update) {
  function onStorage(event) {
    if (event.key === tokenKey || event.key === null) update()
  }
  window.addEventListener('storage', onStorage)
  window.addEventListener('watchparty-session', update)
  return () => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener('watchparty-session', update)
  }
}

export function streamUrl(id) {
  return base + '/videos/' + encodeURIComponent(id) + '/stream'
}

export function socketUrl(id) {
  const url = new URL(base + '/ws/' + encodeURIComponent(id), location.origin)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  return url.href
}

export async function api(path, { method = 'GET', json, body, signal, anonymous = false } = {}) {
  const token = anonymous ? null : getToken()
  const headers = {}
  if (token) headers.Authorization = 'Bearer ' + token
  if (json !== undefined) headers['Content-Type'] = 'application/json'
  let response
  try {
    response = await fetch(base + path, {
      method,
      signal,
      headers,
      credentials: 'include',
      body: json === undefined ? body : JSON.stringify(json),
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new Error('Could not reach WatchParty. Check your connection and try again.', {
      cause: error,
    })
  }
  if (!response.ok) {
    if (response.status === 401 && token && token === getToken()) setToken(null)
    const data = await response.json().catch(() => ({}))
    const detail = Array.isArray(data.detail)
      ? data.detail.map((item) => item.msg).join('. ')
      : data.detail
    throw new Error(
      typeof detail === 'string'
        ? detail
        : 'Request failed (' + response.status + '). Please try again.',
    )
  }
  return response.status === 204 ? null : response.json()
}
