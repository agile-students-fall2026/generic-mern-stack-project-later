import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router'
import RequireAuth from './RequireAuth'
import { setToken, clearToken } from '../api/token'

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<p>Login page</p>} />
        <Route element={<RequireAuth />}>
          <Route path="/" element={<p>Home page</p>} />
        </Route>
      </Routes>
    </MemoryRouter>
  )
}

describe('RequireAuth', () => {
  beforeEach(() => clearToken())

  it('sends a logged-out user to the login page', () => {
    renderAt('/')
    expect(screen.queryByText('Home page')).toBeNull()
    expect(screen.getByText('Login page')).toBeTruthy()
  })

  it('shows the page when a token is saved', () => {
    setToken('test-token')
    renderAt('/')
    expect(screen.getByText('Home page')).toBeTruthy()
  })
})