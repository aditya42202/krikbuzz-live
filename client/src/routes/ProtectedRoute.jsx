import useAuth from '../hooks/useAuth.js'
import { Navigate, useLocation } from 'react-router-dom'

export default function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth()
  const location = useLocation()
  if (loading) return <main className="session-loading"><span className="loader" /><p>Restoring session...</p></main>
  return isAuthenticated ? children : <Navigate to="/login" replace state={{ from: location.pathname }} />
}
