import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.resetModules()
})

it('uses the nginx proxy when the runtime API base is empty', async () => {
  vi.stubEnv('VITE_API_URL', 'http://localhost:3000')
  vi.stubGlobal('__RUNTIME_CONFIG__', { apiBase: '' })
  const fetchMock = vi.fn().mockResolvedValue(Response.json({ categories: [] }))
  vi.stubGlobal('fetch', fetchMock)
  const { api } = await import('./client')
  await api.get('/api/config')
  expect(fetchMock.mock.calls[0][0]).toBe('/api/config')
})
