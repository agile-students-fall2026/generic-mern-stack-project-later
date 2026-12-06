import Badge from './Badge.jsx'
import CategoryTag from './CategoryTag.jsx'
/**
 * Place preview card used on Place Found and Did you mean rows.
 */
export default function PlaceConfirmCard({
  thumbnailUrl,
  name,
  subtitle,
  categoryId,
  categoryLabel,
  sourceTag,
  bestMatch = false,
  isSelected = false,
  onSelect,
  selectable = false,
}) {
  const TagRow = (
    <div className="flex flex-wrap gap-2">
      {categoryLabel && <CategoryTag categoryId={categoryId} label={categoryLabel} />}
      {sourceTag && (
        <Badge className="bg-subtle px-2.5 py-0.5 font-medium">{sourceTag}</Badge>
      )}
    </div>
  )

  // List row on Did you mean (tap to choose)
  if (selectable && onSelect) {
    return (
      <button
        type="button"
        className={`flex w-full items-center gap-3 rounded-input bg-surface px-4 py-2 text-left ${
          isSelected ? 'border-2 border-ink' : 'border border-border'
        }`}
        onClick={onSelect}
        aria-pressed={isSelected}
      >
        <span className="block size-12 shrink-0 overflow-hidden rounded-input bg-border">
          <img className="size-full object-cover" src={thumbnailUrl} alt="" />
        </span>
        <span className="flex flex-1 flex-col">
          <span className="mb-1 text-lg font-bold">{name}</span>
          <span className="mb-2 text-sm text-muted">
            {categoryLabel && <CategoryTag categoryId={categoryId} label={categoryLabel} />}
            {categoryLabel && subtitle && ' · '}
            {subtitle}
          </span>
        </span>
        {bestMatch && (
          <Badge className="shrink-0 bg-peach px-2.5 py-0.5 font-semibold">Best Match</Badge>
        )}
      </button>
    )
  }

  // Big card on Place Found
  return (
    <article className="mb-4 border border-ink">
      <div className="block h-40 overflow-hidden bg-border">
        <img className="size-full object-cover" src={thumbnailUrl} alt="" />
      </div>
      <div className="px-4 py-3">
        <h2 className="mb-1 text-lg font-bold">{name}</h2>
        <p className="mb-2 text-sm text-muted">{subtitle}</p>
        {TagRow}
      </div>
    </article>
  )
}
