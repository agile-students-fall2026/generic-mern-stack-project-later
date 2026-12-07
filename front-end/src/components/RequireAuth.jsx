import { Navigate, Outlet, useLocation } from 'react-router'
import { getToken } from '../api/token'

// Wraps the app pages. No token means the user goes to /login.
export default function RequireAuth() {
  const location = useLocation()

  if (!getToken()) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }
  return <Outlet />
}