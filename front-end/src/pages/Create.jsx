import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { lookupLink } from '../api/createFlow'
import BackLink from '../components/BackLink'
import Button from '../components/Button'

// Places failures arrive as not_found plus a reason. They are not "no place in the post".
function messageForMiss(reason) {
  if (reason === 'missing_key') {
    return 'Place search is unavailable right now. You can search for the place yourself.'
  }
  if (reason === 'timeout') {
    return 'The place search took too long. Try again, or search for the place yourself.'
  }
  if (reason === 'network') {
    return 'The place search could not be reached. Try again, or search for the place yourself.'
  }
  if (reason === 'http' || reason === 'bad_response' || reason === 'invalid') {
    return 'The place search failed. Try again, or search for the place yourself.'
  }
  if (reason === 'city_required') {
    return 'That place has no city yet. You can search for it yourself.'
  }
  return 'We could not find a place for that link. You can search for it yourself.'
}

function messageForApiFailure(err) {
  const message = err && err.message
  if (!message || /^Request failed \(/.test(message)) {
    return 'Could not look up that link. Try again, or search for the place yourself.'
  }
  return message
}

export default function Create() {
  const navigate = useNavigate()
  const location = useLocation()
  // What the user typed in the link box
  const [link, setLink] = useState(location.state?.sourceUrl ?? '')
  const [manualSearch, setManualSearch] = useState(null)
  // Shown when the link is blank, unknown, or the server can't be reached
  const [error, setError] = useState('')
  // True while the lookup request is on its way, so the button can't be pressed twice
  const [finding, setFinding] = useState(false)
  function clearLink() {
    setLink('')
    setError('')
    setManualSearch(null)
  }

  async function handleSubmit(event) {
    // Keep the page from reloading (default form behavior)
    event.preventDefault()
    const sourceUrl = link.trim()
    setError('')
    setManualSearch(null)
    setFinding(true)
    try {
      const result = await lookupLink(sourceUrl)
      // These two are normal answers, not HTTP errors. The server still returns 200.
      if (result.status === 'empty') {
        setError('Paste a link first.')
        return
      }
      if (result.status === 'not_found') {
        setError(messageForMiss(result.reason))
        setManualSearch({ sourceUrl })
        return
      }
      const { lookup } = result
      // Carry candidates and cityId forward so the next pages don't ask again.
      const nextState = {
        sourceUrl,
        lookup,
        candidates: result.candidates ?? [],
        cityId: result.cityId,
      }
      // lookup.status says which screen comes next.
      if (lookup.status === 'found') {
        navigate('/create/identifying', { state: nextState })
        return
      }
      if (lookup.status === 'ambiguous') {
        navigate('/create/matches', { state: nextState })
        return
      }
      // Any other lookup status still leaves manual search.
      setError('We could not find a place for that link.')
      setManualSearch(nextState)
    } catch (err) {
      // err.message is the server's { error: "..." }, or "Can't reach the server..."
      // A failed lookup can still be saved by searching for the place.
      setError(messageForApiFailure(err))
      if (sourceUrl) setManualSearch({ sourceUrl })
    } finally {
      setFinding(false)
    }
  }

  return (
    <section className="p-4 pb-20">
      {/* Back: goes to Home */}
      <BackLink to="/" label="Back to home" className="mb-6" />
      <h1 className="mb-4 text-[1.75rem] leading-[1.2] font-bold">
        Saw a place?
        <br />
        Drop the link.
      </h1>
      <p className="mb-6 leading-[1.4]">
        Paste a link from TikTok. We find the place and pin it to the right city.
      </p>
      <form className="flex flex-col gap-4" onSubmit={handleSubmit} aria-busy={finding}>
        <div className="flex items-center rounded-input border border-border bg-surface pr-1">
          <input
            className="min-w-0 flex-1 bg-transparent px-4 py-3 text-ink focus:outline-none"
            type="url"
            name="link"
            value={link}
            onChange={(event) => {
              setLink(event.target.value)
              setError('')
              setManualSearch(null)
            }}
            disabled={finding}
            placeholder="link…"
            autoComplete="off"
          />
          {/* Only show clear when there is text in the box */}
          {link.length > 0 && (
            <Button
              variant="link"
              className="shrink-0 px-2 py-1 text-xl leading-none no-underline"
              aria-label="Clear link"
              onClick={clearLink}
              disabled={finding}
            >
              ×
            </Button>
          )}
        </div>
        {finding && (
          <p className="text-sm text-muted" role="status">Looking up that link…</p>
        )}
        {error && (
          <p className="text-sm text-error" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" disabled={finding}>
          {finding ? 'Finding…' : 'Find the place'}
        </Button>
        {manualSearch && (
          <Link to="/create/search" state={manualSearch} className="min-h-11 btn-secondary text-center hover:bg-subtle">
            Search manually
          </Link>
        )}
      </form>
    </section>
  )
}