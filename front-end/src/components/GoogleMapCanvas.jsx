import { useEffect, useMemo, useState } from 'react'
import { AdvancedMarker, APIProvider, APILoadingStatus, Map as GoogleMap, Pin, useApiLoadingStatus, useMap, useMapsLibrary } from '@vis.gl/react-google-maps'
import { categoryColors, hasValidCoordinates } from './mapPresentation'

const worldCenter = { lat: 20, lng: 0 }

function MapViewport({ pins, center }) {
  const map = useMap()
  const core = useMapsLibrary('core')
  useEffect(() => {
    if (!map || !core) return
    const first = pins[0]?.coordinates
    if (!first || pins.every(({ coordinates }) => coordinates.lat === first.lat && coordinates.lng === first.lng)) {
      map.setCenter(first ?? center ?? worldCenter)
      map.setZoom(first ? 15 : center ? 12 : 2)
      return
    }
    const bounds = new core.LatLngBounds()
    for (const { coordinates } of pins) bounds.extend(coordinates)
    map.fitBounds(bounds, 48)
  }, [map, core, pins, center])
  return null
}

function Unavailable({ pins, onSelect }) {
  return <div className="rounded-xl bg-subtle p-4">
    <p role="status">The map is unavailable.</p>
    {pins.length > 0 && <ul aria-label="Preview saved places">
      {pins.map((place) => <li key={place.id}>
        <button type="button" className="min-h-11 font-semibold text-brand" onClick={() => onSelect(place.id)}>{place.name}</button>
      </li>)}
    </ul>}
  </div>
}

function PendingMap({ pins, onSelect }) {
  const [timedOut, setTimedOut] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), 15000)
    return () => clearTimeout(timer)
  }, [])
  if (timedOut) return <Unavailable pins={pins} onSelect={onSelect} />
  return <p role="status">Loading map…</p>
}

function MapContents({ mapId, pins, center, onSelect }) {
  const status = useApiLoadingStatus()
  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return <Unavailable pins={pins} onSelect={onSelect} />
  }
  if (status !== APILoadingStatus.LOADED) return <PendingMap pins={pins} onSelect={onSelect} />
  return <div className="h-[clamp(300px,46vh,440px)] w-full border border-border">
    <GoogleMap mapId={mapId} defaultCenter={center ?? worldCenter} defaultZoom={center ? 12 : 2}
      mapTypeControl={false} streetViewControl={false} zoomControl gestureHandling="cooperative"
      onClick={() => onSelect(null)}>
      <MapViewport pins={pins} center={center} />
      {pins.map((place) => <AdvancedMarker key={place.id} position={place.coordinates}
        title={`${place.name} — ${place.categoryLabel}`} clickable onClick={() => onSelect(place.id)}>
        <Pin background={categoryColors[place.categoryId] ?? categoryColors.other} borderColor="#fff" glyphColor="#fff" />
      </AdvancedMarker>)}
    </GoogleMap>
  </div>
}

export default function GoogleMapCanvas({ places, center, label, onSelect }) {
  const pins = useMemo(() => places.filter((place) => hasValidCoordinates(place.coordinates)), [places])
  const apiKey = window.__RUNTIME_CONFIG__?.googleMapsApiKey ?? import.meta.env.VITE_GOOGLE_MAPS_API_KEY
  const mapId = window.__RUNTIME_CONFIG__?.googleMapId ?? import.meta.env.VITE_GOOGLE_MAP_ID
  return <div role="region" aria-label={`${label} places map`}>
    {apiKey && mapId
      ? <APIProvider apiKey={apiKey}>
          <MapContents mapId={mapId} pins={pins} center={hasValidCoordinates(center) ? center : null} onSelect={onSelect} />
        </APIProvider>
      : <Unavailable pins={pins} onSelect={onSelect} />}
  </div>
}
