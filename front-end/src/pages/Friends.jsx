import { useState } from 'react'
import Avatar from '../components/Avatar'
import Button from '../components/Button'
import { useApi } from '../hooks/useApi'
import { LoadingState, ErrorState } from '../components/LoadState'
import {
  getFriends,
  getFriendRequests,
  sendFriendRequest,
  respondToFriendRequest,
  FRIEND_REQUEST_DIRECTION,
  FRIEND_REQUEST_RESPONSE,
} from '../api/friends'
import { searchUsers } from '../api/users'
import { Link } from 'react-router'

const REQUEST_LABELS = { add: 'Add', requested: 'Requested', accept: 'Accept', decline: 'Decline' }

// "Paris" / "Paris, New York" / "No shared lists yet"
function sharedCitiesLabel(cities) {
  return cities.length > 0 ? cities.join(', ') : 'No shared lists yet'
}

// Avatar, name and @username, shared by the request rows and the search rows
function PersonSummary({ person }) {
  return (
    <>
      <Avatar user={person} size="md" />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-semibold">{person.name}</span>
        <span className="truncate text-sm text-muted">@{person.username}</span>
      </div>
    </>
  )
}

export default function Friends() {
  // Load all friends once, then filter locally so typing doesn't hit the server
  const { data, loading, error, retry } = useApi(getFriends)
  const friends = data ?? []
  const [query, setQuery] = useState('')

  // Same rule as the back-end: ignore case and a leading @
  const wanted = query.trim().replace(/^@/, '').toLowerCase()
  const visibleFriends = friends.filter((friend) => friend.username.toLowerCase().includes(wanted))
  const isSearching = wanted !== ''

  // Non-friends come from the server, re-fetched whenever the query changes
  const people = useApi(
    (options) => (wanted ? searchUsers(wanted, options) : Promise.resolve([])),
    [wanted],
  )

  const requests = useApi(getFriendRequests)

  // When the server is down both requests fail, so one "Try again" reloads both
  function retryAll() {
    retry()
    if (requests.error) requests.retry()
  }

  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')

  // One action at a time. `action` returns the message to announce.
  async function runAction(action) {
    setBusy(true)
    setNotice('')
    setActionError('')
    try {
      setNotice(await action())
    } catch (err) {
      setActionError(err.message)
    } finally {
      setBusy(false)
    }
  }

  function addFriend(person) {
    return runAction(async () => {
      const request = await sendFriendRequest(person.id)
      const pendingRequest = { id: request.id, direction: FRIEND_REQUEST_DIRECTION.SENT }
      people.setData((list) => list?.map((item) => (item.id === person.id ? { ...item, pendingRequest } : item)))
      return `Friend request sent to @${person.username}.`
    })
  }

  // Used by the Friend requests section and by Accept on a search result
  function answerRequest(requestId, person, response) {
    const accepted = response === FRIEND_REQUEST_RESPONSE.ACCEPT
    return runAction(async () => {
      await respondToFriendRequest(requestId, response)
      requests.setData((list) => list?.filter((item) => item.id !== requestId))
      // A new friend leaves "Other people"; after a decline they can be added again
      people.setData((list) => list?.flatMap((item) => {
        if (item.id !== person.id) return [item]
        return accepted ? [] : [{ ...item, pendingRequest: null }]
      }))
      if (!accepted) return `Declined @${person.username}'s request.`
      retry() // reload "Your friends" so the new friend shows up
      return `You and ${person.name} are now friends.`
    })
  }

  return (
    <section className="flex flex-col gap-6 p-4">
      <h1 className="text-3xl">Friends</h1>

      <label className="flex flex-col gap-1.5">
        <span className="sr-only">Find by @username</span>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Find by @username"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          className="min-h-11 input-field focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        />
      </label>

      {/* role="status" / "alert" so screen readers announce what Add, Accept or Decline did */}
      {notice && <p role="status" className="rounded-card bg-sage px-4 py-3 text-sm text-ink">{notice}</p>}
      {actionError && <p role="alert" className="rounded-card bg-peach px-4 py-3 text-sm text-ink">{actionError}</p>}

      {requests.error ? (
        !error && <ErrorState message={requests.error.message} onRetry={requests.retry} />
      ) : requests.data?.length > 0 && (
        <section aria-labelledby="friend-requests-heading" className="flex flex-col gap-2">
          <h2 id="friend-requests-heading" className="text-lg">Friend requests</h2>
          <ul aria-label="Friend requests" className="divide-y divide-border">
            {requests.data.map((request) => (
              <li key={request.id} className="flex items-center gap-2 py-3">
                <PersonSummary person={request.from} />
                <Button
                  aria-label={`${REQUEST_LABELS.accept} @${request.from.username}`}
                  disabled={busy}
                  onClick={() => answerRequest(request.id, request.from, FRIEND_REQUEST_RESPONSE.ACCEPT)}
                  className="shrink-0"
                >
                  {REQUEST_LABELS.accept}
                </Button>
                <Button
                  variant="secondary"
                  aria-label={`${REQUEST_LABELS.decline} @${request.from.username}`}
                  disabled={busy}
                  onClick={() => answerRequest(request.id, request.from, FRIEND_REQUEST_RESPONSE.DECLINE)}
                  className="shrink-0"
                >
                  {REQUEST_LABELS.decline}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="your-friends-heading" className="flex flex-col gap-2">
        <h2 id="your-friends-heading" className="text-lg">Your friends</h2>

        {loading ? (
          <LoadingState message="Loading friends…" />
        ) : error ? (
          <ErrorState message={error.message} onRetry={retryAll} />
        ) : friends.length === 0 ? (
          <p className="text-sm text-muted">You haven't added any friends yet.</p>
        ) : visibleFriends.length === 0 ? (
          // role="status" so screen readers hear that the search found nothing
          <p role="status" className="text-sm text-muted">
            No friends match "@{query.trim().replace(/^@/, '')}".
          </p>
        ) : (
          <ul aria-label="Your friends" className="divide-y divide-border">
            {visibleFriends.map((friend) => (
              <li key={friend.id}>
                <Link to={`/friends/${friend.id}`} className="-mx-2 flex items-center gap-3 rounded-input px-2 py-3 hover:bg-subtle focus-visible:outline-3 focus-visible:outline-brand">
                  <Avatar user={friend} size="md" />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-semibold">{friend.name}</span>
                    <span className="truncate text-sm text-muted">
                      @{friend.username} · {sharedCitiesLabel(friend.sharedCities)}
                    </span>
                  </div>
                  <span aria-hidden="true" className="text-muted">›</span>
                </Link>
              </li>
            ))}
          </ul>
        )}

        {isSearching && visibleFriends.length > 0 && (
          <p role="status" className="sr-only">
            {visibleFriends.length} friend{visibleFriends.length === 1 ? '' : 's'} found
          </p>
        )}
      </section>

      {isSearching && (
        <section aria-labelledby="other-people-heading" className="flex flex-col gap-2">
          <h2 id="other-people-heading" className="text-lg">Other people</h2>

          {people.loading ? (
            <LoadingState message="Searching…" />
          ) : people.error ? (
            <ErrorState message={people.error.message} onRetry={people.retry} />
          ) : people.data.length === 0 ? (
            <p role="status" className="text-sm text-muted">
              No one else matches "@{query.trim().replace(/^@/, '')}".
            </p>
          ) : (
            <ul aria-label="Other people" className="divide-y divide-border">
              {people.data.map((person) => (
                <li key={person.id} className="flex items-center gap-3 py-3">
                  <PersonSummary person={person} />
                  {person.pendingRequest?.direction === FRIEND_REQUEST_DIRECTION.RECEIVED ? (
                    <Button
                      aria-label={`${REQUEST_LABELS.accept} @${person.username}`}
                      disabled={busy}
                      onClick={() => answerRequest(person.pendingRequest.id, person, FRIEND_REQUEST_RESPONSE.ACCEPT)}
                      className="shrink-0"
                    >
                      {REQUEST_LABELS.accept}
                    </Button>
                  ) : person.pendingRequest ? (
                    <Button variant="secondary" disabled className="shrink-0">
                      {REQUEST_LABELS.requested}
                    </Button>
                  ) : (
                    <Button
                      aria-label={`${REQUEST_LABELS.add} @${person.username}`}
                      disabled={busy}
                      onClick={() => addFriend(person)}
                      className="shrink-0"
                    >
                      {REQUEST_LABELS.add}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </section>
  )
}