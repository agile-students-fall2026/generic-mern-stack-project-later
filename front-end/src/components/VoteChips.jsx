import Button from './Button'

const choices = [
  { value: 'must-go', label: 'Must-go' },
  { value: 'down', label: 'Down for it' },
  { value: 'pass', label: 'Hard pass' },
]

// The parent saves the choice and supplies the latest counts.
export default function VoteChips({
  value = null,
  onChange,
  counts = {},
  disabled = false,
  label = 'Are you in?',
}) {
  const cannotVote = disabled || typeof onChange !== 'function'

  return (
    <fieldset disabled={cannotVote} className="m-0 min-w-0 border-0 p-0">
      <legend className="mb-2 text-sm leading-5 font-semibold text-[var(--color-ink)]">
        {label}
      </legend>

      <div className="grid grid-cols-3 gap-2">
        {choices.map((choice) => {
          const selected = value === choice.value
          const total = counts?.[choice.value]
          // Show zero, but hide missing or invalid counts.
          const showCount = Number.isSafeInteger(total) && total >= 0

          const colorClasses = {
            'must-go': 'bg-[var(--color-peach)] text-[var(--color-brand-dark)]',
            down: 'bg-[var(--color-powder)] text-[var(--color-ink)]',
            pass: 'bg-[var(--color-subtle)] text-[var(--color-ink)]',
          }

          return (
            <Button
              key={choice.value}
              type="button"
              disabled={cannotVote}
              aria-pressed={selected}
              onClick={() => {
                if (!cannotVote && !selected) onChange(choice.value)
              }}
              className={[
                'relative flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-[var(--radius-button)] border-2 border-transparent px-2 py-3 font-inherit text-center transition-[background-color,border-color] duration-150 ease-in-out',
                colorClasses[choice.value],
                !selected && 'enabled:hover:border-[var(--color-border)]',
                selected && 'border-[var(--color-brand)] shadow-[var(--shadow-button)]',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-brand)]',
                'disabled:cursor-not-allowed disabled:opacity-50',
              ].filter(Boolean).join(' ')}
            >
              {selected && (
                <span aria-hidden="true" className="absolute top-0 right-1 text-xs leading-4 font-bold">
                  ✓
                </span>
              )}
              {showCount && (
                <span className="text-lg leading-none font-bold">{total}</span>
              )}
              <span className="text-xs leading-4 font-semibold">{choice.label}</span>
            </Button>
          )
        })}
      </div>
    </fieldset>
  )
}