const KEY = 'token'

export function getToken() {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

export function setToken(token) {
  try {
    localStorage.setItem(KEY, token)
  } catch {
    // Storage blocked (private mode, etc.): the user just has to log in again later
  }
}

export function clearToken() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // nothing to clear
  }
}