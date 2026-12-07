import { afterEach, beforeEach, vi } from 'vitest'

const mock = vi.hoisted(() => ({
  status: 'LOADED',
  map: { fitBounds: vi.fn(), setCenter: vi.fn(), setZoom: vi.fn() },
  core: {
    LatLngBounds: class {
      points = []
      extend(point) { this.points.push(point) }
    },
  },
}))

export const sdk = mock

vi.mock('@vis.gl/react-google-maps', () => ({
  APIProvider: ({ children }) => children,
  APILoadingStatus: { LOADED: 'LOADED', FAILED: 'FAILED', AUTH_FAILURE: 'AUTH_FAILURE' },
  useApiLoadingStatus: () => sdk.status,
  useMapsLibrary: () => sdk.core,
  useMap: () => sdk.map,
  Map: ({ mapId, children }) => <div data-map-id={mapId}>{children}</div>,
  AdvancedMarker: ({ position, title, clickable, onClick, children }) => (
    <button disabled={!clickable} aria-label={title} data-position={JSON.stringify(position)} onClick={onClick}>{children}</button>
  ),
  Pin: ({ background }) => <span data-pin-color={background} />,
}))

beforeEach(() => {
  sdk.status = 'LOADED'
  for (const method of Object.values(sdk.map)) method.mockClear()
  vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', 'test-browser-key')
  vi.stubEnv('VITE_GOOGLE_MAP_ID', 'test-map-id')
})

afterEach(() => vi.unstubAllEnvs())
