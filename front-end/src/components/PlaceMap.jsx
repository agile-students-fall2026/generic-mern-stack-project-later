import CategoryTag from './CategoryTag.jsx'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { categoryColors, hasValidCoordinates } from './mapPresentation'

const tileUrl = import.meta.env.VITE_MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const tileAttribution = import.meta.env.VITE_MAP_ATTRIBUTION
  || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

export default function PlaceMap({ places, center, label }) {
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const tilesRef = useRef(null)
  const previewRef = useRef(null)
  const [selectedId, setSelectedId] = useState(null)
  const [tileError, setTileError] = useState(false)
  const selected = places.find((place) => place.id === selectedId)
  const previewId = selected?.id
  const unlocated = places.filter((place) => !hasValidCoordinates(place.coordinates))
  const centerLat = hasValidCoordinates(center) ? center.lat : 20
  const centerLng = hasValidCoordinates(center) ? center.lng : 0

  useEffect(() => {
    if (previewId) previewRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [previewId])

  useEffect(() => {
    const map = L.map(containerRef.current, { scrollWheelZoom: false })
    mapRef.current = map
    const tiles = L.tileLayer(tileUrl, { attribution: tileAttribution, maxZoom: 19 })
    tiles.on('tileerror', () => setTileError(true))
    tiles.addTo(map)
    tilesRef.current = tiles
    map.on('click', () => setSelectedId(null))
    const observer = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => map.invalidateSize({ pan: false }))
      : null
    observer?.observe(containerRef.current)
    return () => {
      observer?.disconnect()
      tiles.off()
      map.remove()
      mapRef.current = null
      tilesRef.current = null
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    const markers = L.layerGroup().addTo(map)
    const points = []
    places.forEach((place) => {
      if (!hasValidCoordinates(place.coordinates)) return
      const point = [place.coordinates.lat, place.coordinates.lng]
      points.push(point)
      const pin = document.createElement('span')
      pin.className = "flex h-9 w-9 items-center justify-center border-[3px] border-white rounded-[50%_50%_50%_5px] rotate-[-45deg] shadow-[0_2px_6px_#0005] text-transparent text-[0px] after:content-[''] after:w-[9px] after:h-[9px] after:border-2 after:border-white after:rounded-full"
      pin.style.backgroundColor = categoryColors[place.categoryId] ?? categoryColors.other
      pin.textContent = place.categoryLabel?.slice(0, 1) || '•'
      pin.setAttribute('aria-hidden', 'true')
      const title = `${place.name} — ${place.categoryLabel}`
      const marker = L.marker(point, {
        icon: L.divIcon({ className: 'bg-transparent border-0 focus-visible:outline-3 focus-visible:outline-[var(--color-brand)] focus-visible:outline-offset-[3px] focus-visible:rounded-xl', html: pin, iconSize: [36, 44], iconAnchor: [18, 42] }),
        title,
        keyboard: true,
      }).addTo(markers)
      marker.getElement()?.setAttribute('aria-label', title)
      marker.on('click', () => setSelectedId(place.id))
      marker.on('keydown', ({ originalEvent }) => {
        if (originalEvent.key === 'Enter' || originalEvent.key === ' ') {
          L.DomEvent.stop(originalEvent)
          setSelectedId(place.id)
        }
      })
    })
    if (points.length) {
      map.fitBounds(points, { padding: [36, 48], maxZoom: 15, animate: false })
    } else {
      map.setView([centerLat, centerLng], 12, { animate: false })
    }
    return () => {
      markers.eachLayer((marker) => marker.off())
      markers.remove()
    }
  }, [places, centerLat, centerLng])

  return (
    <div className="w-full min-w-0">
      <p className="mb-2.5 text-xs text-[var(--color-muted)]">Select a pin to preview a place. Use + / − to zoom.</p>
      <div ref={containerRef} className="h-[clamp(300px,46vh,440px)] w-full border border-[var(--color-border)] rounded-2xl bg-[var(--color-map-background)] isolate z-0" role="region" aria-label={`${label} places map`} />
      {tileError && (
        <div className="mt-3 p-4 bg-[var(--color-subtle)] rounded-xl text-sm leading-[1.6]" role="status">
          <p className="my-3.5">The map background couldn’t load. You can still select pins or use List view.</p>
          <button className="min-h-11 text-[var(--color-brand)] font-semibold hover:text-[var(--color-brand-dark)] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[var(--color-brand)]" type="button" onClick={() => { setTileError(false); tilesRef.current?.redraw() }}>Retry map background</button>
        </div>
      )}
      {places.length === 0 && <p className="mt-3 mb-[14px] p-4 bg-[var(--color-subtle)] rounded-xl text-sm leading-[1.6]">No places to show on this map.</p>}
      {unlocated.length > 0 && (
        <div className="mt-3 p-4 bg-[var(--color-subtle)] rounded-xl text-sm leading-[1.6]">
          <p className="my-3.5">{unlocated.length} {unlocated.length === 1 ? 'place has' : 'places have'} no map location yet:</p>
          {unlocated.map((place) => <Link className="block min-h-11 pt-2 text-[var(--color-brand)] font-semibold hover:text-[var(--color-brand-dark)] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[var(--color-brand)]" key={place.id} to={`/place/${place.id}`}>{place.name}</Link>)}
        </div>
      )}
      {selected && (
        <section ref={previewRef} className="mt-3.5 p-4 border border-[var(--color-border)] rounded-2xl bg-white shadow-[var(--shadow-card)] scroll-mb-[88px] [&>h2]:text-xl [&>h2]:[overflow-wrap:anywhere] [&>p]:mt-1.5 [&>p]:text-sm [&>p]:text-[var(--color-muted)]" aria-label="Selected place" aria-live="polite">
          <div className="flex items-center justify-between gap-3">
            <CategoryTag categoryId={selected.categoryId} label={selected.categoryLabel} />
            <button className="min-h-11 min-w-11 text-2xl rounded-lg focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[var(--color-brand)]" type="button" aria-label="Close place preview" onClick={() => setSelectedId(null)}>×</button>
          </div>
          <h2>{selected.name}</h2>
          <p>{selected.neighborhood}</p>
          <p>{selected.tally['must-go']} must-go · {selected.tally.down} down · {selected.tally.pass} pass</p>
          <Link className="inline-flex min-h-11 items-center mt-2 text-[var(--color-brand-dark)] font-semibold focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[var(--color-brand)]" to={`/place/${selected.id}`}>View place details →</Link>
        </section>
      )}
    </div>
  )
}
