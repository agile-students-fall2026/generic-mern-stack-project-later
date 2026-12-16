// all requests to the back-end go through here
// pages shouldn't call fetch directly, add a function in api/<area>.js instead
import { getToken, clearToken } from './token.js'

// nginx writes window.__RUNTIME_CONFIG__ at startup. An empty apiBase stays on this origin.
// `npm run dev` sets VITE_API_URL. `npm run build` leaves it empty (.env.production).
const runtimeBase = window.__RUNTIME_CONFIG__?.apiBase
const BASE_URL = runtimeBase ?? import.meta.env.VITE_API_URL ?? ''

if (runtimeBase == null && !import.meta.env.VITE_API_URL && import.meta.env.MODE === 'development') {
  console.warn('VITE_API_URL is not set. Copy front-end/.env.example to front-end/.env.')
}

const UNREACHABLE_MESSAGE = "Can't reach the server. Check your connection and try again."

// nginx answers with one of these when the back-end is down
const GATEWAY_ERRORS = [502, 503, 504]

// status 0 = couldn't reach the server at all
export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

// Pages where a 401 is expected, so we shouldn't bounce the user to /login
const AUTH_PAGES = ['/login', '/signup']

function handleExpiredSession() {
  clearToken()
  if (!AUTH_PAGES.includes(window.location.pathname)) {
    window.location.assign('/login')
  }
}
// A 401 from these means "wrong password", not "session expired"
const NO_SESSION_REDIRECT = ['/api/users/me/password']

async function request(path, { method = 'GET', body, signal } = {}) {
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`

  let response
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers: Object.keys(headers).length ? headers : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    })
  } catch (err) {
    // we cancelled it ourselves, let the page ignore it
    if (err.name === 'AbortError') throw err
    // fetch only throws here if the server is down
    throw new ApiError(UNREACHABLE_MESSAGE, 0)
  }

  // some routes might not send a body back
  const data = await response.json().catch(() => null)

  // back-end sends errors as { error: "..." }
  if (!response.ok) {
    // A 401 from a login/signup attempt means "wrong password", not "session expired"
    if (
      response.status === 401 &&
      !path.startsWith('/api/auth/') &&
      !NO_SESSION_REDIRECT.includes(path)
    ) {
      handleExpiredSession()
    }

    // Our back-end always replies with JSON, so no JSON means nginx sent this
    if (GATEWAY_ERRORS.includes(response.status) && data === null) {
      throw new ApiError(UNREACHABLE_MESSAGE, 0)
    }

    throw new ApiError(data?.error || `Request failed (${response.status})`, response.status)
  }
  return data
}

// options is just { signal } for cancelling, it's optional
export const api = {
  get: (path, options) => request(path, { ...options, method: 'GET' }),
  post: (path, body, options) => request(path, { ...options, method: 'POST', body }),
  patch: (path, body, options) => request(path, { ...options, method: 'PATCH', body }),
  put: (path, body, options) => request(path, { ...options, method: 'PUT', body }),
}