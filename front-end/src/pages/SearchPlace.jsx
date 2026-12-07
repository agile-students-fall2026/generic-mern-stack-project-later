import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { getSearchCities, searchPlacesByCity } from '../api/createFlow'
import { useApi } from '../hooks/useApi'
import TextField from '../components/TextField'
import Button from '../components/Button'
import CategoryTag from '../components/CategoryTag'
import { ErrorState, LoadingState } from '../components/LoadState'

// How many saved cities to suggest under the City box
const MAX_CITY_SUGGESTIONS = 5

function cityLabel(city) {
  return `${city.name}, ${city.country}`
}

export default function SearchPlace() {
  const location = useLocation()
  const context = location.state
  const sourceUrl = context?.sourceUrl ?? context?.lookup?.url

  if (!sourceUrl) {
    return (
      <section className="px-5 py-8">
        <h1 className="text-2xl font-semibold">Search for a place</h1>
        <p className="mt-3 text-muted">Start by pasting a link on the Create screen.</p>
        <Link to="/create" className="mt-5 inline-flex min-h-11 items-center font-semibold text-brand underline">Go to Create</Link>
      </section>
    )
  }

  return <PlaceSearch key={location.key} context={context} sourceUrl={sourceUrl} />
}

function PlaceSearch({ context, sourceUrl }) {
  const navigate = useNavigate()
  const cities = useApi(getSearchCities)
  // null until the user types, so the city from the lookup can fill the box once cities load
  const [typedCity, setTypedCity] = useState(null)
  const [text, setText] = useState('')
  const [submitted, setSubmitted] = useState(null)
  const search = useApi(
    (options) => submitted
      ? searchPlacesByCity(submitted.city, submitted.query, options)
      : Promise.resolve(null),
    [submitted],
  )

  const lookupCity = cities.data?.find((city) => city.id === context.cityId)
  const city = typedCity ?? context.cityName ?? (lookupCity ? cityLabel(lookupCity) : '')
  const typed = city.trim().toLowerCase()
  // Saved cities that contain what was typed. Any other city can still be typed in full.
  const suggestions = (cities.data ?? [])
    .map(cityLabel)
    .filter((label) => label.toLowerCase().includes(typed) && label.toLowerCase() !== typed)
    .slice(0, MAX_CITY_SUGGESTIONS)

  function chooseCity(value) {
    setTypedCity(value)
    setSubmitted(null)
  }

  function handleSearch(event) {
    event.preventDefault()
    if (!city.trim() || !text.trim()) return
    setSubmitted({ city: city.trim(), query: text.trim() })
  }

  function choosePlace(placeId) {
    // An unmatched link has no lookup ID. Preserve its source without inventing one.
    const lookup = context.lookup ?? sourceFromUrl(sourceUrl)
    navigate('/create/identifying', {
      state: { lookup, sourceUrl, placeId, cityName: submitted.city, manualSearch: true },
    })
  }

  return (
    <section className="px-5 py-6 pb-20">
      <Link to="/create" state={{ sourceUrl }} className="inline-flex min-h-11 items-center text-sm font-semibold text-muted underline">
        Edit pasted link
      </Link>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight">Search for a place</h1>
      <p className="mt-2 text-sm text-muted">Choose a city and find the place you had in mind. You’ll confirm it before saving.</p>

      {cities.loading ? <LoadingState message="Loading cities…" /> : cities.error ? (
        <ErrorState message={cities.error.message} onRetry={cities.retry} />
      ) : (
        <form onSubmit={handleSearch} className="mt-6 flex flex-col gap-4">
          <TextField
            label="City"
            value={city}
            onChange={(event) => chooseCity(event.target.value)}
            hint="Pick one below or type any city, like Madrid, Spain."
            autoComplete="off"
          />
          {suggestions.length > 0 && (
            <div role="group" aria-label="Suggested cities" className="-mt-2 flex flex-wrap gap-2">
              {suggestions.map((label) => (
                <Button key={label} variant="secondary" className="px-3 text-sm" onClick={() => chooseCity(label)}>
                  {label}
                </Button>
              ))}
            </div>
          )}
          <TextField
            label="Place name, neighborhood or category"
            type="search"
            value={text}
            onChange={(event) => { setText(event.target.value); setSubmitted(null) }}
            autoComplete="off"
          />
          <Button type="submit" disabled={!city.trim() || !text.trim() || Boolean(submitted && search.loading)}>
            {submitted && search.loading ? 'Searching…' : 'Search places'}
          </Button>
        </form>
      )}

      {submitted && (
        <section aria-label="Search results" className="mt-7">
          {search.loading ? <LoadingState message="Searching places…" /> : search.error ? (
            <ErrorState message={search.error.message} onRetry={search.retry} />
          ) : search.data?.length === 0 ? (
            <p role="status" className="rounded-card bg-subtle px-4 py-3 text-sm">No places found for “{submitted.query}” in {submitted.city}. Try another name or city, or edit your pasted link above.</p>
          ) : (
            <>
              <p role="status" className="mb-3 text-sm text-muted">{search.data?.length} {search.data?.length === 1 ? 'place' : 'places'} found in {submitted.city}. Choose one to review.</p>
              <ul className="flex flex-col gap-3">
                {search.data?.map((place) => (
                  <li key={place.placeId}>
                    <Button variant="secondary" className="flex w-full items-center gap-3 text-left" onClick={() => choosePlace(place.placeId)}>
                      <ResultPhoto key={place.photoUrl} photoUrl={place.photoUrl} />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{place.name}</span>
                        <span className="mt-1 flex flex-wrap items-center gap-2 text-sm font-normal text-muted">
                          {place.categoryLabel && <CategoryTag categoryId={place.categoryId} label={place.categoryLabel} />}
                          <span>{place.neighborhood ?? place.subtitle}</span>
                        </span>
                      </span>
                      <span aria-hidden="true">→</span>
                    </Button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
    </section>
  )
}

function sourceFromUrl(url) {
  const source = { url }
  try {
    const hostname = new URL(url).hostname
    if (hostname === 'tiktok.com' || hostname.endsWith('.tiktok.com')) source.platform = 'TikTok'
    if (hostname === 'instagram.com' || hostname.endsWith('.instagram.com')) source.platform = 'Instagram'
  } catch {
    // Keep the original text so it can be edited; do not invent a lookup ID.
  }
  return source
}

function ResultPhoto({ photoUrl }) {
  const [failed, setFailed] = useState(false)
  return (
    <span aria-hidden="true" className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-input bg-subtle text-xs font-normal text-muted">
      {photoUrl && !failed
        ? <img src={photoUrl} alt="" className="size-full object-cover" onError={() => setFailed(true)} />
        : 'No photo'}
    </span>
  )
}