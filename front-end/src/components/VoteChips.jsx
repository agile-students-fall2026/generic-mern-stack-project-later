import Button from './Button'
 
// Each choice carries its own colours. The "!" keeps them winning over the
// btn-primary styles that Button adds, including its hover colour.
const choices = [
  { value: 'must-go', label: 'Must-go', color: 'bg-peach! text-brand-dark! hover:bg-peach!' },
  { value: 'down', label: 'Down for it', color: 'bg-powder! text-ink! hover:bg-powder!' },
  { value: 'pass', label: 'Hard pass', color: 'bg-subtle! text-ink! hover:bg-subtle!' },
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
      <legend className="mb-2 text-sm font-semibold text-ink">{label}</legend>
 
      <div className="grid grid-cols-3 gap-2">
        {choices.map((choice) => {
          const selected = value === choice.value
          const total = counts?.[choice.value]
          // Show zero, but hide missing or invalid counts.
          const showCount = Number.isSafeInteger(total) && total >= 0
 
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
                'relative flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 border-2 px-2! py-3! text-center font-[inherit] rounded-button! cursor-pointer transition-colors duration-150',
                'focus-visible:outline-2! focus-visible:outline-offset-2! disabled:cursor-not-allowed disabled:opacity-50',
                choice.color,
                // The selected chip gets a brand border and a small shadow instead of a tick.
                selected
                  ? 'border-brand shadow-button'
                  : 'border-transparent enabled:hover:border-border',
              ].join(' ')}
            >
              {showCount && (
                <span className="text-lg leading-none font-bold">{total}</span>
              )}
              <span className="text-xs font-semibold">{choice.label}</span>
            </Button>
          )
        })}
      </div>
    </fieldset>
  )
}
 