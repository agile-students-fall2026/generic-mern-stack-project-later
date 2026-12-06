import AvatarStack from './AvatarStack'
import { Link } from 'react-router'
import BackLink from './BackLink'

export default function CityHeader({ city, view, onViewChange }) {
  const members = city.members ?? []

  return (
    <header className="border-b border-[var(--color-border)] px-5 py-6">
      <div className="mb-8 flex items-center justify-between gap-3">
        <BackLink to="/" label="Your lists" />
        <div className="flex shrink-0 gap-1 rounded-xl bg-[var(--color-subtle)] p-1" role="group" aria-label="City view">
          {['list', 'map'].map((option) => (
            <button
              key={option}
              className="min-h-11 min-w-[60px] cursor-pointer rounded-lg border-0 bg-transparent px-3.5 py-2 font-[inherit] text-sm text-[var(--color-muted)] hover:bg-[var(--color-border)] hover:text-[var(--color-ink)] aria-pressed:bg-[var(--color-ink)] aria-pressed:text-white focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[var(--color-brand)]"
              type="button"
              aria-pressed={view === option}
              aria-controls="city-view"
              onClick={() => onViewChange(option)}
            >
              {option === 'list' ? 'List' : 'Map'}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-5">
        <div className="min-w-0 flex-[1_1_190px]">
          <h1 className="m-0 text-[clamp(28px,7vw,36px)] font-semibold leading-[1.15] tracking-[-0.035em] [overflow-wrap:anywhere]">
            {city.name}
          </h1>
          <p className="mt-2.5 mb-0 text-sm leading-[1.5] text-[var(--color-muted)]">
            {city.placeCount} {city.placeCount === 1 ? 'place' : 'places'} saved by the group
          </p>
        </div>
        <Link
          className="flex min-h-11 flex-col items-end gap-1.5 rounded-lg text-[var(--color-muted)] no-underline hover:text-[var(--color-ink)] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[var(--color-brand)]"
          to={`/city/${encodeURIComponent(city.id)}/members`}
          aria-label={`View ${members.length} ${members.length === 1 ? 'member' : 'members'} of ${city.name}`}
        >
          <span aria-hidden="true">
            <AvatarStack members={members} />
          </span>
          <span className="text-xs">Members <span aria-hidden="true">↗</span></span>
        </Link>
      </div>
    </header>
  )
}
