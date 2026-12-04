import { Link } from 'react-router'
import AvatarStack from './AvatarStack.jsx'

/**
 * home screen card for one city list (#79).
 * expects a city header from mockDataLayer: { id, name, placeCount, members }.
 * tapping the card opens that city's page.
 */
export default function CityListCard({ city }) {
  const { id, name, placeCount, members } = city
  // split members into the ones we show and a count of the overflow

  return (
    // link (not <a>) so navigation happens client-side without a page reload
    <Link
      to={`/city/${id}`}
      className="mx-4 mb-3 flex items-center justify-between rounded-xl border border-[var(--color-border)] bg-white p-4 text-inherit no-underline shadow-[0_1px_4px_rgba(0,0,0,0.08)] transition-colors duration-150 hover:border-[var(--color-brand)] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[var(--color-brand)]"
    >
      <div className="city-card__info">
        <h3 className="m-0 text-[1.1rem]">{name}</h3>
        <p className="mt-1 mb-0 text-[0.9rem] text-[#666]">
          {placeCount} {placeCount === 1 ? 'place' : 'places'}
        </p>
      </div>

      <AvatarStack members={members} max={3} />
    </Link>
  )
}
