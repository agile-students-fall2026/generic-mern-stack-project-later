import CategoryTag from './CategoryTag.jsx'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import GoogleMapCanvas from './GoogleMapCanvas'
import { hasValidCoordinates } from './mapPresentation'

export default function PlaceMap({ places, center, label, Canvas = GoogleMapCanvas }) {
  const previewRef = useRef(null)
  const [selectedId, setSelectedId] = useState(null)
  const selected = places.find((place) => place.id === selectedId)
  const previewId = selected?.id
  const unlocated = places.filter((place) => !hasValidCoordinates(place.coordinates))
  useEffect(() => {
    if (previewId) previewRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [previewId])

  return (
    <div className="w-full min-w-0">
      <p className="mb-2.5 text-xs text-[var(--color-muted)]">Select a pin to preview a place. Use + / − to zoom.</p>
      <Canvas places={places} center={center} label={label} onSelect={setSelectedId} />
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
