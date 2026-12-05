import { api } from './client.js'
import { setToken, clearToken } from './token.js'

// The server returns { token, user }. We save the token and return the user.
export async function login(usernameOrEmail, password) {
  const { token, user } = await api.post('/api/auth/login', { email: usernameOrEmail, password })
  setToken(token)
  return user
}

// POST /api/auth/signup
export async function signup({ username, email, password }) {
  const { token, user } = await api.post('/api/auth/signup', { username, email, password })
  setToken(token)
  return user
}

// POST /api/auth/logout
export async function logout() {
  clearToken()
  return api.post('/api/auth/logout', {})
}

// POST /api/auth/forgot-password
export function forgotPassword(email) {
  return api.post('/api/auth/forgot-password', { email })
}

// POST /api/auth/reset-password   (forgot-password flow, no current password)
export function resetPassword(newPassword) {
  return api.post('/api/auth/reset-password', { newPassword })
}

// GET /api/users/username-available?username=xyz
export function checkUsernameAvailable(username, options) {
  return api.get(`/api/users/username-available?username=${encodeURIComponent(username)}`, options)
}