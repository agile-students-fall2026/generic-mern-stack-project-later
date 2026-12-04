import Avatar from './Avatar.jsx'

/**
 * Home-screen banner for one pending list invite (#67).
 * Expects an invite shaped by getPendingInvites: { id, cityName, sender }.
 * Home decides what Join does; the banner only reports the click.
 */
export default function InviteBanner({ invite, onJoin }) {
  // Figma shows first name only ("Zainab invited you...")
  const senderName = invite.sender?.name.trim().split(/\s+/)[0] ?? 'Someone'

  return (
    <div className="mx-4 mb-4 flex items-center gap-3 rounded-[var(--radius-card)] bg-[var(--color-peach)] px-4 py-3.5">
      {invite.sender && <Avatar user={invite.sender} size="sm" />}
      <p className="min-w-0 flex-1 text-sm leading-5 text-[var(--color-ink)]">
        {senderName} invited you to the <strong>{invite.cityName}</strong> list
      </p>
      <button
        type="button"
        className="min-h-11 cursor-pointer rounded-[var(--radius-pill)] border-0 bg-[var(--color-ink)] px-5 font-semibold text-[var(--color-surface)] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[var(--color-brand)]"
        aria-label={`Join the ${invite.cityName} list`}
        onClick={() => onJoin(invite)}
      >
        Join
      </button>
    </div>
  )
}
