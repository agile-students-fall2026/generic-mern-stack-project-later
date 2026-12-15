import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import Avatar from '../components/Avatar'
import { sendListInvites } from '../api/listMembers'
import { useApi } from '../hooks/useApi'
import { LoadingState, ErrorState } from '../components/LoadState'
import { getFriend } from '../api/friends'
import { getConfig } from '../api/config'
import { getMyProfile } from '../api/users'
import BackLink from '../components/BackLink'
import Button from '../components/Button'
import PlaceImage from '../components/PlaceImage.jsx'

// "2025-03-01" -> "Mar 2025". timeZone UTC so the month doesn't shift a day back in New York.
function formatMonthYear(isoDate) {
  return new Date(isoDate).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })
}

function voteLabel(value, voteOptions) {
  return voteOptions.find((option) => option.value === value)?.label ?? 'Not voted'
}

function firstName(fullName) {
  return fullName.trim().split(/\s+/)[0]
}

export default function FriendProfile() {
  const { userId } = useParams()
  const me = useApi(getMyProfile)
  // The server 404s on your own id, so skip the request and redirect below
  const isSelf = me.data?.id === userId
  const profile = useApi(
    (options) => (me.data && !isSelf ? getFriend(userId, options) : Promise.resolve(null)),
    [userId, me.data?.id],
  )
  const config = useApi(getConfig) // vote labels
  const [pickerOpen, setPickerOpen] = useState(false)
  // Successful invitations sent on this visit.
  const [invitedListIds, setInvitedListIds] = useState(() => new Set())
  const [notice, setNotice] = useState('')
  const [sending, setSending] = useState(false)
  const [inviteError, setInviteError] = useState('')

  if (isSelf) return <Navigate to="/profile" replace />

  if (me.loading || profile.loading || config.loading) return <LoadingState message="Loading profile…" />

  if (me.error) return <ErrorState message={me.error.message} onRetry={me.retry} />

  if (profile.error?.status === 404) {
    return (
      <section className="px-5 py-10 text-center">
        <h1 className="text-2xl font-semibold">We couldn’t find this friend</h1>
        <Link to="/friends" className="mt-4 inline-block font-semibold text-brand hover:text-brand-dark">
          Back to friends
        </Link></section>
    )
  }

  if (profile.error || config.error) {
    const failed = profile.error ?? config.error
    return <ErrorState message={failed.message} onRetry={() => { profile.retry(); config.retry() }} />
  }

  const data = profile.data
  const { friend, stats, sharedCities, recentlySaved, invitableLists } = data
  const name = firstName(friend.name)
  const canInviteSomewhere = invitableLists.some(
    (list) => !list.alreadyInvited && !invitedListIds.has(list.listId),
  )

  async function invite(list) {
    setSending(true)
    setInviteError('')
    setNotice('')
    try {
      await sendListInvites({ listId: list.listId, toUserIds: [friend.id] })
      setInvitedListIds((prev) => new Set(prev).add(list.listId))
      setNotice(`Invited ${name} to ${list.cityName}.`)
      setPickerOpen(false)
    } catch (error) {
      setInviteError(error.message)
    } finally {
      setSending(false)
    }
  }

  const statTiles = [
    { label: 'places saved', value: stats.placesSaved },
    { label: stats.listsShared === 1 ? 'list shared' : 'lists shared', value: stats.listsShared },
    { label: 'places visited', value: stats.placesVisited },
  ]

  return (
    <section className="px-5 py-6">
      <BackLink to="/friends" label="Back to friends" className="mb-6" />

      <div className="flex items-center gap-4">
        <Avatar user={friend} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-semibold tracking-tight">{friend.name}</h1>
          <p className="truncate text-sm text-muted">
            @{friend.username} · Friends since {formatMonthYear(data.friendsSince)}
          </p>
        </div>
      </div>

      <dl className="mt-6 grid grid-cols-3 gap-3">
        {statTiles.map((stat) => (
          <div key={stat.label} className="rounded-card bg-subtle p-3">
            <dd className="text-2xl font-semibold">{stat.value}</dd>
            <dt className="text-xs text-muted">{stat.label}</dt>
          </div>
        ))}
      </dl>

      <h2 className="mt-8 text-sm font-semibold text-muted">Lists you share</h2>
      {sharedCities.length === 0 ? (
        <p className="mt-2 text-sm text-muted">You’re not on any lists together yet.</p>
      ) : (
        <ul className="mt-2 flex flex-wrap gap-2">
          {sharedCities.map((city) => (
            <li key={city.id}>
              <Link
                to={`/city/${city.id}`}
                className="inline-block rounded-button border border-border px-4 py-2 font-semibold hover:border-brand focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-brand"
              >
                {city.name}
              </Link>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-8 text-sm font-semibold text-muted">Recently saved</h2>
      {recentlySaved.length === 0 ? (
        <p className="mt-2 text-sm text-muted">{name} hasn’t saved anything to your shared lists yet.</p>
      ) : (
        <ul aria-label="Recently saved" className="mt-2 divide-y divide-border">
          {recentlySaved.map((item) => (
            <li key={item.savedPlaceId}>
              <Link to={`/place/${item.placeId}`} className="-mx-2 flex items-center gap-3 rounded-input px-2 py-3 hover:bg-subtle focus-visible:outline-3 focus-visible:outline-brand">
                <PlaceImage src={item.thumbnailUrl} categoryId={item.categoryId} className="size-12 shrink-0 rounded-input" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{item.name}</p>
                  <p className="truncate text-sm text-muted">
                    {item.cityName} · {item.sourcePlatform}
                  </p>
                </div>
                <span className={`shrink-0 text-sm ${item.myVote ? 'font-semibold' : 'text-muted'}`}>
                  {voteLabel(item.myVote, config.data.voteOptions)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {notice && (
        <p role="status" className="mt-6 text-sm font-semibold">
          {notice}
        </p>
      )}
      {inviteError && <p role="alert" className="mt-4 text-sm text-error">{inviteError}</p>}

      <div className="mt-8">
        {invitableLists.length === 0 ? (
          <p className="text-center text-sm text-muted">{name} is already on all your lists.</p>
        ) : (
          <>
            <Button
              onClick={() => setPickerOpen((open) => !open)}
              disabled={!canInviteSomewhere || sending}
              aria-expanded={pickerOpen}
              className="w-full"
            >
              Invite to list
            </Button>

            {pickerOpen && (
              <ul aria-label="Choose a list" className="mt-3 flex flex-col gap-2">
                {invitableLists.map((list) => {
                  const invited = list.alreadyInvited || invitedListIds.has(list.listId)
                  return (
                    <li key={list.listId}>
                      <Button
                        variant="secondary"
                        onClick={() => invite(list)}
                        aria-label={`Invite ${name} to ${list.cityName}`}
                        disabled={invited || sending}
                        className="flex w-full items-center justify-between rounded-button border border-border px-4 py-3 text-left hover:border-brand focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-brand disabled:opacity-50 disabled:hover:border-border"
                      >
                        <span className="font-semibold">{list.cityName}</span>
                        <span className="text-sm text-muted">{invited ? 'Invite sent' : 'Invite'}</span>
                      </Button>
                    </li>
                  )
                })}
              </ul>
            )}
          </>
        )}
      </div>
    </section>
  )
}
