import CategoryTag from './CategoryTag.jsx'
import { useState } from 'react'
import { Link } from 'react-router'

function PlacePhoto({ place }) {
  const [failedUrl, setFailedUrl] = useState(null)

  return (
    <div
      className="grid h-[88px] w-[76px] place-items-center overflow-hidden rounded-[10px] bg-[var(--color-peach)] text-2xl max-[359px]:h-[68px] max-[359px]:w-[52px]"
      aria-hidden="true"
    >
      {place.photoUrl && failedUrl !== place.photoUrl ? (
        <img
          className="h-full w-full object-cover"
          src={place.photoUrl}
          alt=""
          loading="lazy"
          onError={() => setFailedUrl(place.photoUrl)}
        />
      ) : <span>📍</span>}
    </div>
  )
}

export default function RankedCityList({ places }) {
  if (places.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--color-border)] px-4 py-7 text-center [&>h2]:m-0 [&>h2]:text-xl [&>h2]:font-semibold [&>h2]:text-[var(--color-ink)] [&>p]:mt-1.5 [&>p]:text-sm [&>p]:leading-[1.5] [&>p]:text-[var(--color-muted)]">
        <h2>No places saved yet</h2>
        <p>Save a place to start planning with your group.</p>
        <Link
          className="mt-3 inline-flex min-h-11 items-center font-semibold text-[var(--color-brand-dark)] underline focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[var(--color-brand)]"
          to="/create"
        >
          Add a place
        </Link>
      </div>
    )
  }

  return (
    <>
      <div className="mb-5 [&>h2]:m-0 [&>h2]:text-xl [&>h2]:font-semibold [&>h2]:text-[var(--color-ink)] [&>p]:mt-1.5 [&>p]:text-sm [&>p]:leading-[1.5] [&>p]:text-[var(--color-muted)]">
        <h2>Your group’s picks</h2>
        <p>Most must-go votes first</p>
      </div>

      <ol
        className="m-0 grid list-none gap-3.5 p-0"
        aria-label="Places ranked by must-go votes"
      >
        {places.map((place, index) => {
          const totalVotes = place.tally['must-go'] + place.tally.down + place.tally.pass

          return (
            <li key={place.savedPlaceId}>
              <Link
                className="relative grid grid-cols-[76px_minmax(0,1fr)] items-start gap-3.5 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 text-[var(--color-ink)] no-underline hover:border-[var(--color-brand)] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[var(--color-brand)] max-[359px]:grid-cols-[52px_minmax(0,1fr)] max-[359px]:gap-2.5 max-[359px]:p-3"
                to={`/place/${place.id}`}
                aria-label={`View ${place.name}`}
              >
                <PlacePhoto place={place} />

                <div>
                  <CategoryTag categoryId={place.categoryId} label={place.categoryLabel} />

                  <h3 className="m-0 text-base leading-[1.35] font-semibold [overflow-wrap:anywhere]">
                    {place.name}
                  </h3>

                  <p className="mt-[5px] text-xs leading-[1.5] text-[var(--color-muted)]">
                    {place.neighborhood}
                  </p>

                  {totalVotes === 0 ? (
                    <p className="mt-3.5 text-xs leading-[1.5] text-[var(--color-muted)]">
                      No votes yet
                    </p>
                  ) : (
                    <dl
                      className="mt-3.5 flex flex-wrap gap-x-3 gap-y-1.5 text-[11px]"
                      aria-label="Group votes"
                    >
                      <div className="flex items-baseline gap-1">
                        <dt className="text-[var(--color-muted)]">Must-go</dt>
                        <dd className="m-0 text-[13px] font-semibold text-[var(--color-brand-dark)]">
                          {place.tally['must-go']}
                        </dd>
                      </div>
                      <div className="flex items-baseline gap-1">
                        <dt className="text-[var(--color-muted)]">Down for it</dt>
                        <dd className="m-0 text-[13px] font-semibold">
                          {place.tally.down}
                        </dd>
                      </div>
                      <div className="flex items-baseline gap-1">
                        <dt className="text-[var(--color-muted)]">Pass</dt>
                        <dd className="m-0 text-[13px] font-semibold">
                          {place.tally.pass}
                        </dd>
                      </div>
                    </dl>
                  )}
                </div>

                <span
                  className="absolute top-3 right-3 text-xs tabular-nums text-[var(--color-muted)]"
                  aria-hidden="true"
                >
                  {index + 1}
                </span>
              </Link>
            </li>
          )
        })}
      </ol>
    </>
  )
}