import { useLocation, Navigate, useNavigate } from 'react-router'
import Button from '../components/Button'

/**
 * Shown right after POST /api/saved-places succeeds.
 * Identifying.jsx puts the server's placeName, cityName, and cityId in router state.
 */
export default function SaveSuccess() {
  const location = useLocation()
  const navigate = useNavigate()
  const { cityId, cityName, placeName } = location.state ?? {}

  if (!cityId || !placeName) {
    return <Navigate to="/create" replace />
  }
  return (
    <section className="px-5 py-6 pb-20">
      <h1 className="mb-4 text-[1.75rem] leading-[1.2] font-bold">Saved!</h1>
      <p className="mb-6 rounded-card bg-subtle p-4 leading-normal">
        <strong>{placeName}</strong> was added to your {cityName} list. Your group can vote on it
        from the city page.
      </p>
      <Button className="mb-4 w-full" onClick={() => navigate(`/city/${cityId}`)}>
        Open {cityName} list
      </Button>
      <Button variant="link" className="w-full text-muted" onClick={() => navigate('/create')}>
        Add another place
      </Button>
    </section>
  )
}