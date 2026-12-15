import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.resetModules()
})

async function getConfig(fetchMock) {
  const { api } = await import('./client')
  await api.get('/api/config')
  return fetchMock.mock.calls[0][0]
}

it('uses the nginx proxy when the runtime API base is empty', async () => {
  vi.stubEnv('VITE_API_URL', 'http://localhost:3000')
  vi.stubGlobal('__RUNTIME_CONFIG__', { apiBase: '' })
  const fetchMock = vi.fn().mockResolvedValue(Response.json({ categories: [] }))
  vi.stubGlobal('fetch', fetchMock)
  expect(await getConfig(fetchMock)).toBe('/api/config')
})

it('uses VITE_API_URL when the page has no runtime config', async () => {
  vi.stubEnv('VITE_API_URL', 'http://api.example.test')
  const fetchMock = vi.fn().mockResolvedValue(Response.json({ categories: [] }))
  vi.stubGlobal('fetch', fetchMock)
  expect(await getConfig(fetchMock)).toBe('http://api.example.test/api/config')
})

it('calls the API on this origin when the production base is empty', async () => {
  vi.stubEnv('VITE_API_URL', '')
  const fetchMock = vi.fn().mockResolvedValue(Response.json({ categories: [] }))
  vi.stubGlobal('fetch', fetchMock)
  expect(await getConfig(fetchMock)).toBe('/api/config')
})
